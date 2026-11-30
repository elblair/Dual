"""Community habits on Explore: a fixed list anyone can join, daily check-ins, and a leaderboard of every member."""

from datetime import timedelta

from app.habits import HABITS
from app.logic import utcnow
from app.models import HabitCheckin



def habits(player):
    r = player.get("/habits")
    assert r.status_code == 200, r.text
    return {h["id"]: h for h in r.json()}


def test_every_habit_is_listed_with_nobody_in_it(player):
    hs = player.get("/habits").json()
    assert {h["id"] for h in hs} == {h.id for h in HABITS}
    assert all(h["members"] == 0 and not h["joined"] for h in hs)


def test_habits_that_suit_my_interests_come_first(player):
    player.patch("/me", {"interests": ["guitar"]})
    first = player.get("/habits").json()[0]
    assert first["id"] == "practice-15" and first["matchesInterests"]


def test_join_check_in_and_the_leaderboard(duo):
    ari, sam = duo
    r = ari.post("/habits/read-20-pages/join")
    assert r.status_code == 200 and r.json()["joined"] and r.json()["members"] == 1
    sam.post("/habits/read-20-pages/join")
    r = sam.post("/habits/read-20-pages/checkin", {})
    assert r.status_code == 200, r.text
    detail = r.json()
    assert detail["checkedInToday"] and detail["myStreak"] == 1
    board = detail["leaderboard"]
    assert [row["person"]["name"] for row in board] == ["Sam", "Ari"]
    assert board[0]["week"] == 1 and board[0]["isYou"] and not board[1]["isYou"]
    assert sam.post("/habits/read-20-pages/checkin", {}).status_code == 409


def test_checking_in_needs_joining_first(player):
    assert player.post("/habits/journal/checkin", {}).status_code == 409


def test_streaks_count_days_in_a_row(player, db):
    player.post("/habits/journal/join")
    today = utcnow().date()
    for back in (1, 2, 4):
        db.add(HabitCheckin(habit_id="journal", user_id=player.id, day=today - timedelta(days=back), created_at=utcnow()))
    db.commit()
    detail = player.get("/habits/journal").json()
    assert detail["myStreak"] == 2 and not detail["checkedInToday"]
    detail = player.post("/habits/journal/checkin", {"day": today.isoformat()}).json()
    assert detail["myStreak"] == 3 and detail["leaderboard"][0]["total"] == 4


def test_a_date_far_from_today_is_refused(player):
    player.post("/habits/journal/join")
    far = (utcnow().date() - timedelta(days=5)).isoformat()
    assert player.post("/habits/journal/checkin", {"day": far}).status_code == 422


def test_the_one_day_window_cannot_count_two_days_at_once(player):
    """The phone's date may be a day either side of the server's; checking in for today and then for an earlier day is
    refused, so the window never gives an extra day."""
    player.post("/habits/journal/join")
    today = utcnow().date()
    assert player.post("/habits/journal/checkin", {"day": today.isoformat()}).status_code == 200
    r = player.post("/habits/journal/checkin", {"day": (today - timedelta(days=1)).isoformat()})
    assert r.status_code == 409
    assert player.get("/habits/journal").json()["leaderboard"][0]["total"] == 1


def test_leaving_takes_me_off_the_leaderboard(duo):
    ari, sam = duo
    ari.post("/habits/journal/join")
    sam.post("/habits/journal/join")
    r = ari.post("/habits/journal/leave")
    assert r.json()["members"] == 1 and not r.json()["joined"]


def test_unknown_habits_are_404(player):
    assert player.get("/habits/nope").status_code == 404
    assert player.post("/habits/nope/join").status_code == 404


def test_faces_and_hiding_from_habit_leaderboards(duo):
    ari, sam = duo
    ari.post("/habits/journal/join")
    sam.post("/habits/journal/join")
    h = next(x for x in ari.get("/habits").json() if x["id"] == "journal")
    assert [f["name"] for f in h["faces"]] == ["Ari", "Sam"]
    assert sam.patch("/me", {"showOnHabits": False}).json()["showOnHabits"] is False
    detail = ari.get("/habits/journal").json()
    assert detail["members"] == 2 and [r["person"]["name"] for r in detail["leaderboard"]] == ["Ari"]
    assert [f["name"] for f in detail["faces"]] == ["Ari"]
    # I still see myself
    assert [r["person"]["name"] for r in sam.get("/habits/journal").json()["leaderboard"]] == ["Ari", "Sam"]
