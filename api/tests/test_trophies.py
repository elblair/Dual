"""Trophies and titles (SCRUM-26/27): earned from real duels and check-ins; an earned one can be worn as a title."""

from datetime import timedelta

from app import progression as cfg
from app.logic import utcnow
from app.models import Checkin, User
from tests.test_progression import finished_duel


def trophies(player):
    return {t["id"]: t for t in player.get("/me/stats").json()["trophies"]}


def test_every_trophy_is_listed_unearned_for_a_new_account(player):
    ts = player.get("/me/stats").json()["trophies"]
    assert [t["id"] for t in ts] == [t.id for t in cfg.TROPHIES]
    assert all(not t["earned"] and t["progress"] == 0 for t in ts)
    assert {t["id"]: t["how"] for t in ts}["hat-trick"] == "Win 3 duels in a row"


def test_first_step_and_first_win(duo, db):
    ari, sam = duo
    finished_duel(db, ari, sam, winner="creator", checkins_a=1)
    t = trophies(ari)
    assert t["first-step"]["earned"] and t["first-win"]["earned"]
    assert not trophies(sam)["first-win"]["earned"]


def test_perfect_week_needs_every_dot(duo, db):
    ari, sam = duo
    finished_duel(db, ari, sam, checkins_a=6)
    assert not trophies(ari)["perfect-week"]["earned"]
    finished_duel(db, ari, sam, checkins_a=7)
    assert trophies(ari)["perfect-week"]["earned"]


def test_streaks_count_duel_days_in_a_row(duo, db):
    ari, sam = duo
    d = finished_duel(db, ari, sam)
    d.length_days = 14
    db.commit()
    start = utcnow() - timedelta(days=40)
    for i in range(8):  # 8 duel days in a row
        db.add(Checkin(duel_id=d.id, user_id=ari.id, day_index=i, confirmed=True, minutes=20, note="", created_at=start + timedelta(days=i)))
    db.commit()
    t = trophies(ari)
    assert t["streak-7"]["earned"] and t["streak-7"]["progress"] == 7
    assert not t["streak-30"]["earned"] and t["streak-30"]["progress"] == 8


def test_a_streak_follows_the_duel_clock_not_the_utc_date(duo, db):
    """Check-ins saved on the same UTC date (advance_duel.py, or evenings in America) still count as days in a row."""
    ari, sam = duo
    d = finished_duel(db, ari, sam)
    now = utcnow()
    for i in range(7):
        db.add(Checkin(duel_id=d.id, user_id=ari.id, day_index=i, confirmed=True, minutes=20, note="", created_at=now))
    db.commit()
    assert trophies(ari)["streak-7"]["earned"]


def test_a_missed_duel_day_breaks_the_streak(duo, db):
    ari, sam = duo
    d = finished_duel(db, ari, sam)
    start = utcnow() - timedelta(days=40)
    for i in (0, 1, 2, 4, 5, 6):  # day 3 missed
        db.add(Checkin(duel_id=d.id, user_id=ari.id, day_index=i, confirmed=True, minutes=20, note="", created_at=start + timedelta(days=i)))
    db.commit()
    assert trophies(ari)["streak-7"]["progress"] == 3


def test_hat_trick_needs_three_wins_in_a_row(duo, db):
    ari, sam = duo
    for winner in ("creator", "creator", "opponent", "creator", "creator"):
        finished_duel(db, ari, sam, winner=winner)
    assert trophies(ari)["hat-trick"]["progress"] == 2
    finished_duel(db, ari, sam, winner="creator")
    assert trophies(ari)["hat-trick"]["earned"]


def test_social_butterfly_counts_different_people(make_player, db):
    me = make_player("Me")
    for n in range(5):
        finished_duel(db, me, make_player(f"P{n}"))
    assert trophies(me)["social-butterfly"]["earned"]


def test_ride_or_die_needs_six_finished_duels_with_one_friend(duo, db):
    ari, sam = duo
    for _ in range(6):
        finished_duel(db, ari, sam)
    assert trophies(ari)["ride-or-die"]["earned"]


def test_explorer_counts_different_hobbies(duo, db):
    ari, sam = duo
    for hobby in ("guitar", "running", "guitar"):
        d = finished_duel(db, ari, sam)
        d.hobby_id = hobby
    db.commit()
    assert trophies(ari)["explorer"]["progress"] == 2
    d = finished_duel(db, ari, sam)
    d.hobby_id = "cooking"
    db.commit()
    assert trophies(ari)["explorer"]["earned"]


def test_good_sport_counts_my_friends_confirmed_check_ins(duo, db):
    ari, sam = duo
    for _ in range(3):
        finished_duel(db, ari, sam, checkins_b=7)  # 21 of Sam's check-ins, confirmed
    assert trophies(ari)["good-sport"]["earned"]
    assert not trophies(sam)["good-sport"]["earned"]


# ---------------------------------------------------------------- titles


def test_an_earned_trophy_can_be_worn_as_a_title_and_friends_see_it(duo, db):
    ari, sam = duo
    finished_duel(db, ari, sam, winner="creator", checkins_a=7)
    me = ari.patch("/me", {"titleId": "perfect-week"}).json()
    assert (me["titleId"], me["title"]) == ("perfect-week", "Perfectionist")
    rival = sam.get("/groups").json()["rivals"][0]
    assert rival["person"]["title"] == "Perfectionist"
    board = {r["name"]: r["title"] for r in sam.get("/groups").json()["leaderboard"]}
    assert board["Ari"] == "Perfectionist" and board["Sam"] is None


def test_an_unearned_or_unknown_trophy_cannot_be_worn(player):
    assert player.patch("/me", {"titleId": "hat-trick"}).status_code == 400
    assert player.patch("/me", {"titleId": "nope"}).status_code == 422
    assert player.get("/me").json()["title"] is None


def test_a_refused_title_changes_nothing_else(player):
    r = player.patch("/me", {"bio": "New", "titleId": "hat-trick"})
    assert r.status_code == 400
    assert player.get("/me").json()["bio"] is None


def test_null_takes_the_title_off(duo, db):
    ari, sam = duo
    finished_duel(db, ari, sam, checkins_a=1)
    ari.patch("/me", {"titleId": "first-step"})
    assert ari.patch("/me", {"titleId": None}).json()["title"] is None


def test_deleting_the_account_removes_the_title(duo, db):
    ari, sam = duo
    finished_duel(db, ari, sam, checkins_a=1)
    ari.patch("/me", {"titleId": "first-step"})
    ari.client.delete("/me", headers=ari.headers)
    assert db.get(User, ari.id).title is None
