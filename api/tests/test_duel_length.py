"""Configurable duel length (SCRUM-14): the creator picks 1 to 365 days, every rule uses it, and weekly / N-times-a-week
limits apply per week (weeks count from the start; a last partial week allows no more check-ins than it has days)."""

import pytest

from tests.test_duels import backdate
from tests.test_frequency import next_day, start


def create(ari, sam, **body):
    return ari.post("/duels", {"hobbyId": "guitar", "minutes": 20, "friendId": sam.id, **body})


# ---------------------------------------------------------------- picking a length


def test_the_length_defaults_to_seven_days(duo):
    ari, sam = duo
    assert ari.challenge(sam)["lengthDays"] == 7


@pytest.mark.parametrize("days", [1, 3, 30, 365])
def test_any_length_from_1_to_365_is_stored_and_returned(duo, days):
    ari, sam = duo
    d = create(ari, sam, lengthDays=days).json()
    assert (d["lengthDays"], d["slots"]) == (days, days)  # daily: one dot a day


@pytest.mark.parametrize("days", [0, -1, 366])
def test_a_length_outside_1_to_365_is_refused(duo, days):
    ari, sam = duo
    assert create(ari, sam, lengthDays=days).status_code == 422


def test_the_same_invite_with_another_length_is_a_new_duel(duo):
    ari, sam = duo
    week = create(ari, sam).json()
    again = create(ari, sam, lengthDays=7).json()
    month = create(ari, sam, lengthDays=30).json()
    assert week["id"] == again["id"] and month["id"] != week["id"]


# ---------------------------------------------------------------- the clock


def test_a_short_duel_ends_after_its_last_day(duo, db):
    ari, sam = duo
    duel_id = start(ari, sam, lengthDays=3)
    ari.post(f"/duels/{duel_id}/checkin")
    next_day(db, ari, duel_id)
    d = next_day(db, ari, duel_id)
    assert (d["status"], d["today"]) == ("active", 2)  # the last day
    d = next_day(db, ari, duel_id)
    assert d["status"] == "finished" and d["result"]["winner"] == "me"


def test_a_long_duel_keeps_going_past_day_seven(duo, db):
    ari, sam = duo
    duel_id = start(ari, sam, lengthDays=30)
    backdate(db, duel_id, 10)
    d = ari.duel(duel_id)
    assert (d["status"], d["today"]) == ("active", 10)
    assert ari.post(f"/duels/{duel_id}/checkin").status_code == 200
    backdate(db, duel_id, 20)
    d = ari.duel(duel_id)
    assert d["status"] == "finished" and d["myDays"] == [10]


def test_no_check_in_after_a_forfeit_ends_a_long_duel(duo):
    ari, sam = duo
    duel_id = start(ari, sam, lengthDays=30)
    sam.post(f"/duels/{duel_id}/forfeit")
    assert ari.post(f"/duels/{duel_id}/checkin").status_code == 400


def test_a_rematch_keeps_the_length(duo):
    ari, sam = duo
    duel_id = start(ari, sam, lengthDays=14)
    sam.post(f"/duels/{duel_id}/forfeit")
    for kind in ("same", "easier"):
        assert ari.post(f"/duels/{duel_id}/rematch", {"kind": kind}).json()["lengthDays"] == 14


# ---------------------------------------------------------------- weekly and N times a week over several weeks


@pytest.mark.parametrize(
    ("days", "settings", "slots"),
    [
        (7, {"frequency": "weekly"}, 1),
        (14, {"frequency": "weekly"}, 2),
        (30, {"frequency": "weekly"}, 5),  # 4 full weeks + 2 days
        (7, {"frequency": "perWeek", "timesPerWeek": 3}, 3),
        (30, {"frequency": "perWeek", "timesPerWeek": 3}, 14),  # 3+3+3+3, then 2 days left
        (10, {"frequency": "perWeek", "timesPerWeek": 5}, 8),  # 5, then 3 days left
    ],
)
def test_slots_add_up_the_weekly_quotas(duo, days, settings, slots):
    ari, sam = duo
    assert create(ari, sam, lengthDays=days, **settings).json()["slots"] == slots


def test_n_times_a_week_is_per_week_not_per_duel(duo, db):
    ari, sam = duo
    duel_id = start(ari, sam, lengthDays=14, frequency="perWeek", timesPerWeek=2)
    for _ in range(2):
        assert ari.post(f"/duels/{duel_id}/checkin").status_code == 200
        next_day(db, ari, duel_id)
    r = ari.post(f"/duels/{duel_id}/checkin")  # day 3, week 1 is full
    assert r.status_code == 400 and "this week" in r.json()["detail"]
    backdate(db, duel_id, 5)  # day 8: week 2
    assert ari.post(f"/duels/{duel_id}/checkin").status_code == 200
    assert len(ari.duel(duel_id)["myDays"]) == 3


def test_weekly_allows_one_each_week(duo, db):
    ari, sam = duo
    duel_id = start(ari, sam, lengthDays=14, frequency="weekly")
    assert ari.post(f"/duels/{duel_id}/checkin").status_code == 200
    next_day(db, ari, duel_id)
    assert ari.post(f"/duels/{duel_id}/checkin").status_code == 400
    backdate(db, duel_id, 6)  # day 7
    assert ari.post(f"/duels/{duel_id}/checkin").status_code == 200


def test_the_streak_breaks_when_a_past_week_missed_its_quota(duo, db):
    ari, sam = duo
    duel_id = start(ari, sam, lengthDays=21, frequency="perWeek", timesPerWeek=2)
    ari.post(f"/duels/{duel_id}/checkin")
    assert ari.get("/me/stats").json()["currentStreak"] == 1
    backdate(db, duel_id, 7)  # week 2: week 1 had only 1 of 2
    ari.post(f"/duels/{duel_id}/checkin")
    assert ari.get("/me/stats").json()["currentStreak"] == 0


def test_the_streak_holds_while_each_week_is_on_track(duo, db):
    ari, sam = duo
    duel_id = start(ari, sam, lengthDays=21, frequency="perWeek", timesPerWeek=2)
    for _ in range(2):
        ari.post(f"/duels/{duel_id}/checkin")
        next_day(db, ari, duel_id)
    backdate(db, duel_id, 5)  # day 7: week 2, nothing done yet but 7 days to do 2
    assert ari.get("/me/stats").json()["currentStreak"] == 2
