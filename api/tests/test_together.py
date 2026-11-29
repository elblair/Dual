"""Compete / Together (SCRUM-42). Compete has a winner as before. Together has none: the Result says who completed the goal
(every check-in done in a yes/no duel; the shared total reached the target in a number duel). Completing earns the XP of a
win but is not counted as a win."""

from tests.test_duels import backdate


def together(ari, sam, length=2, **settings):
    body = {"hobbyId": "guitar", "minutes": 20, "friendId": sam.id, "mode": "together", "lengthDays": length,
            "verification": "honor", **settings}
    r = ari.post("/duels", body)
    assert r.status_code == 200, r.text
    sam.accept(r.json()["id"])
    return r.json()["id"]


def check_in(player, duel_id, amount=None):
    r = player.post(f"/duels/{duel_id}/checkin", {"amount": amount} if amount is not None else None)
    assert r.status_code == 200, r.text


def play_days(db, duel_id, days, *players):
    """Each player checks in on each of the next `days` days."""
    for _ in range(days):
        for p in players:
            check_in(p, duel_id)
        backdate(db, duel_id, 1)


# ---------------------------------------------------------------- creating


def test_the_mode_is_stored_and_shown_to_the_invited_friend(duo):
    ari, sam = duo
    r = ari.post("/duels", {"hobbyId": "guitar", "minutes": 20, "friendId": sam.id, "mode": "together"})
    assert r.json()["mode"] == "together"
    assert sam.duels()[0]["mode"] == "together"


def test_compete_is_the_default(duo):
    ari, sam = duo
    assert ari.challenge(sam)["mode"] == "compete"


# ---------------------------------------------------------------- yes / no


def test_together_has_no_winner_and_both_completed(duo, db):
    ari, sam = duo
    duel_id = together(ari, sam)
    play_days(db, duel_id, 2, ari, sam)
    result = ari.duel(duel_id)["result"]
    assert result == {"winner": None, "forfeitedBy": None, "completed": "both"}


def test_together_says_who_completed_it_from_each_side(duo, db):
    ari, sam = duo
    duel_id = together(ari, sam)
    play_days(db, duel_id, 1, ari, sam)
    play_days(db, duel_id, 1, ari)  # Sam missed day 2
    assert ari.duel(duel_id)["result"]["completed"] == "me"
    assert sam.duel(duel_id)["result"]["completed"] == "them"


def test_nobody_completed_it(duo, db):
    ari, sam = duo
    duel_id = together(ari, sam)
    backdate(db, duel_id, 2)
    assert ari.duel(duel_id)["result"]["completed"] == "neither"


def test_a_rest_day_does_not_break_completion(duo, db):
    ari, sam = duo
    duel_id = together(ari, sam)
    ari.post(f"/duels/{duel_id}/rest")
    check_in(sam, duel_id)
    backdate(db, duel_id, 1)
    play_days(db, duel_id, 1, ari, sam)
    assert ari.duel(duel_id)["result"]["completed"] == "both"


def test_a_weekly_together_duel_needs_every_slot(duo, db):
    ari, sam = duo
    duel_id = together(ari, sam, length=7, frequency="weekly")
    check_in(ari, duel_id)
    backdate(db, duel_id, 7)
    assert ari.duel(duel_id)["result"]["completed"] == "me"


def test_whoever_forfeits_did_not_complete_it_and_nobody_wins(duo, db):
    ari, sam = duo
    duel_id = together(ari, sam, length=1)
    check_in(ari, duel_id)
    check_in(sam, duel_id)
    sam.post(f"/duels/{duel_id}/forfeit")
    result = ari.duel(duel_id)["result"]
    assert result["winner"] is None and result["forfeitedBy"] == "them" and result["completed"] == "me"


def test_compete_still_has_a_winner_and_no_completion(duo, db):
    ari, sam = duo
    d = ari.challenge(sam)
    sam.accept(d["id"])
    check_in(ari, d["id"])
    backdate(db, d["id"], 7)
    assert ari.duel(d["id"])["result"] == {"winner": "me", "forfeitedBy": None, "completed": None}


# ---------------------------------------------------------------- numbers: a shared total


def test_a_number_together_duel_completes_when_the_shared_total_reaches_the_target(duo, db):
    ari, sam = duo
    duel_id = together(ari, sam, length=1, unit="miles", target=10)
    check_in(ari, duel_id, 6)
    check_in(sam, duel_id, 4.5)  # neither reached 10 alone
    backdate(db, duel_id, 1)
    assert ari.duel(duel_id)["result"] == {"winner": None, "forfeitedBy": None, "completed": "both"}


def test_a_shared_total_under_the_target_is_neither(duo, db):
    ari, sam = duo
    duel_id = together(ari, sam, length=1, unit="miles", target=10)
    check_in(ari, duel_id, 6)
    backdate(db, duel_id, 1)
    assert ari.duel(duel_id)["result"]["completed"] == "neither"


def test_a_number_together_duel_without_a_target_has_nothing_to_complete(duo, db):
    ari, sam = duo
    duel_id = together(ari, sam, length=1, unit="pages")
    check_in(ari, duel_id, 30)
    backdate(db, duel_id, 1)
    assert ari.duel(duel_id)["result"] == {"winner": None, "forfeitedBy": None, "completed": None}


# ---------------------------------------------------------------- rewards


def test_completing_earns_win_xp_but_is_not_a_win(duo, db):
    ari, sam = duo
    duel_id = together(ari, sam)
    play_days(db, duel_id, 2, ari)  # only Ari completes it
    ari.duel(duel_id)  # settle
    a, s = ari.get("/me/stats").json(), sam.get("/me/stats").json()
    assert a["duelsWon"] == 0 and s["duelsWon"] == 0
    # Ari: 2 check-ins (10 each) + 50 for completing. Sam: Ari's 2 confirmed check-ins (25 each), no bonus.
    assert a["xp"] == 2 * 10 + 50
    assert s["xp"] == 2 * 25


def test_groups_count_no_win_loss_or_tie_for_together(duo, db):
    ari, sam = duo
    duel_id = together(ari, sam)
    play_days(db, duel_id, 2, ari, sam)
    groups = ari.get("/groups").json()
    row = groups["rivals"][0]
    assert (row["finished"], row["wins"], row["losses"], row["ties"]) == (1, 0, 0, 0)
    assert all(r["wins"] == 0 for r in groups["leaderboard"])


def test_a_rematch_keeps_together(duo, db):
    ari, sam = duo
    duel_id = together(ari, sam)
    backdate(db, duel_id, 2)
    assert ari.post(f"/duels/{duel_id}/rematch", {"kind": "same"}).json()["mode"] == "together"
