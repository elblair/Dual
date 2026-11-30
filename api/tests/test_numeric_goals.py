"""Number duels (SCRUM-43, SCRUM-16): the creator picks a unit ("miles") and an optional target total for the whole duel;
each check-in logs an amount, logging again the same day adds to it, totals come from the data, and the higher total wins."""

import base64

import pytest

from tests.test_duels import backdate

JPEG = base64.b64encode(b"\xff\xd8\xff\xe0" + b"0" * 200).decode()


def number_duel(ari, sam, unit="miles", target=None, verification="mutual", length=7, frequency="daily"):
    body = {"hobbyId": "running", "minutes": 20, "friendId": sam.id, "unit": unit, "target": target,
            "verification": verification, "lengthDays": length, "frequency": frequency}
    if frequency == "perWeek":
        body["timesPerWeek"] = 2
    r = ari.post("/duels", body)
    assert r.status_code == 200, r.text
    sam.accept(r.json()["id"])
    return r.json()["id"]


def log(player, duel_id, amount):
    return player.post(f"/duels/{duel_id}/checkin", {"amount": amount})


# ---------------------------------------------------------------- creating


def test_a_number_duel_keeps_its_unit_and_whole_duel_target(duo):
    ari, sam = duo
    d = ari.duel(number_duel(ari, sam, unit="  pages ", target=300))
    assert (d["unit"], d["target"], d["myTotal"], d["theirTotal"]) == ("pages", 300, 0, 0)


def test_a_yes_no_duel_has_no_totals(duo):
    ari, sam = duo
    d = ari.challenge(sam)
    sam.accept(d["id"])
    assert (ari.duel(d["id"])["myTotal"], ari.duel(d["id"])["theirTotal"]) == (None, None)


def test_a_target_needs_a_unit(duo):
    ari, sam = duo
    r = ari.post("/duels", {"hobbyId": "running", "minutes": 20, "friendId": sam.id, "target": 10})
    assert r.status_code == 422


# ---------------------------------------------------------------- logging


def test_a_check_in_logs_an_amount_and_my_total_counts_it_at_once(duo):
    ari, sam = duo
    duel_id = number_duel(ari, sam)
    r = log(ari, duel_id, 3.5)
    assert r.status_code == 200, r.text
    assert (r.json()["myTotal"], r.json()["myDays"]) == (3.5, [0])


def test_logging_again_the_same_day_adds_to_that_day(duo):
    ari, sam = duo
    duel_id = number_duel(ari, sam, unit="drinks", verification="honor")
    log(ari, duel_id, 2)
    r = log(ari, duel_id, 1)
    assert r.status_code == 200, r.text
    d = r.json()
    assert (d["myTotal"], d["myDays"]) == (3, [0])  # still one check-in (one dot) for the day
    assert sam.duel(duel_id)["theirTotal"] == 3  # honor: counts at once


def test_decimals_add_up_cleanly(duo):
    ari, sam = duo
    duel_id = number_duel(ari, sam, verification="honor")
    log(ari, duel_id, 0.1)
    assert log(ari, duel_id, 0.2).json()["myTotal"] == 0.3


def test_the_friends_total_counts_only_confirmed_amounts(duo):
    ari, sam = duo
    duel_id = number_duel(ari, sam)
    log(ari, duel_id, 4)
    d = sam.duel(duel_id)
    assert d["theirTotal"] == 0 and d["theirPending"]["amount"] == 4
    assert sam.post(f"/duels/{duel_id}/confirm").json()["theirTotal"] == 4


def test_logging_more_after_a_confirm_asks_the_friend_to_confirm_the_new_total(duo):
    ari, sam = duo
    duel_id = number_duel(ari, sam)
    log(ari, duel_id, 4)
    sam.post(f"/duels/{duel_id}/confirm")
    log(ari, duel_id, 2)
    d = sam.duel(duel_id)
    assert d["theirPending"]["amount"] == 6 and d["theirTotal"] == 0
    assert sam.post(f"/duels/{duel_id}/confirm").json()["theirTotal"] == 6


def test_the_activity_feed_shows_the_amount(duo):
    ari, sam = duo
    duel_id = number_duel(ari, sam)
    log(ari, duel_id, 5)
    assert ari.duel(duel_id)["activity"][0]["amount"] == 5


@pytest.mark.parametrize("amount", [None, 0, -1, 10_001, 0.001])
def test_a_number_duel_needs_a_sensible_amount(duo, amount):
    ari, sam = duo
    duel_id = number_duel(ari, sam)
    r = ari.post(f"/duels/{duel_id}/checkin", {"amount": amount} if amount is not None else None)
    assert r.status_code == 422, r.text


def test_a_day_can_not_go_over_the_maximum(duo):
    ari, sam = duo
    duel_id = number_duel(ari, sam)
    log(ari, duel_id, 9_000)
    assert log(ari, duel_id, 2_000).status_code == 422


def test_a_yes_no_duel_refuses_an_amount_and_still_works_without_one(duo):
    ari, sam = duo
    d = ari.challenge(sam)
    sam.accept(d["id"])
    assert log(ari, d["id"], 3).status_code == 422
    assert ari.post(f"/duels/{d['id']}/checkin").status_code == 200
    # ...and a second plain check-in the same day is still refused.
    assert ari.post(f"/duels/{d['id']}/checkin").status_code == 400


def test_logging_more_does_not_use_another_slot_of_a_weekly_quota(duo):
    ari, sam = duo
    duel_id = number_duel(ari, sam, frequency="perWeek", length=14)
    log(ari, duel_id, 2)
    assert log(ari, duel_id, 3).status_code == 200
    assert ari.duel(duel_id)["myDays"] == [0]


def test_logging_after_the_duel_ended_is_refused(duo, db):
    ari, sam = duo
    duel_id = number_duel(ari, sam, length=2)
    log(ari, duel_id, 1)
    backdate(db, duel_id, 3)
    assert log(ari, duel_id, 1).status_code == 400


# ---------------------------------------------------------------- photos


def test_a_photo_number_duel_sends_the_amount_with_the_photo(duo):
    ari, sam = duo
    duel_id = number_duel(ari, sam, verification="photo")
    assert ari.post(f"/duels/{duel_id}/checkin/photo", {"image": JPEG}).status_code == 422  # amount missing
    r = ari.post(f"/duels/{duel_id}/checkin/photo", {"image": JPEG, "amount": 6.2})
    assert r.status_code == 200, r.text
    assert sam.duel(duel_id)["theirPending"]["amount"] == 6.2
    # One photo a day: no adding more with the one-tap check-in.
    assert log(ari, duel_id, 1).status_code == 400


def test_a_declined_photo_takes_its_amount_with_it(duo):
    ari, sam = duo
    duel_id = number_duel(ari, sam, verification="photo")
    ari.post(f"/duels/{duel_id}/checkin/photo", {"image": JPEG, "amount": 6})
    sam.post(f"/duels/{duel_id}/decline")
    assert ari.duel(duel_id)["myTotal"] == 0


# ---------------------------------------------------------------- who wins


def test_the_higher_total_wins_even_with_fewer_check_ins(duo, db):
    ari, sam = duo
    duel_id = number_duel(ari, sam, length=2)
    log(ari, duel_id, 1)
    log(sam, duel_id, 10)
    backdate(db, duel_id, 1)
    log(ari, duel_id, 1)  # Ari checked in on both days, Sam on one
    backdate(db, duel_id, 1)
    assert ari.duel(duel_id)["result"]["winner"] == "them"
    assert sam.duel(duel_id)["result"]["winner"] == "me"


def test_equal_totals_tie(duo, db):
    ari, sam = duo
    duel_id = number_duel(ari, sam, length=1, verification="honor")
    log(ari, duel_id, 2.5)
    log(sam, duel_id, 1)
    log(sam, duel_id, 1.5)
    backdate(db, duel_id, 1)
    assert ari.duel(duel_id)["result"]["winner"] == "tie"


def test_pending_amounts_count_at_the_end(duo, db):
    ari, sam = duo
    duel_id = number_duel(ari, sam, length=1)  # mutual: nobody confirms before the end
    log(sam, duel_id, 3)
    backdate(db, duel_id, 1)
    d = ari.duel(duel_id)
    assert d["result"]["winner"] == "them" and d["theirTotal"] == 3


def test_a_forfeit_still_beats_a_higher_total(duo):
    ari, sam = duo
    duel_id = number_duel(ari, sam)
    log(ari, duel_id, 50)
    ari.post(f"/duels/{duel_id}/forfeit")
    assert sam.duel(duel_id)["result"]["winner"] == "me"


def test_a_rematch_keeps_the_unit_and_target(duo, db):
    ari, sam = duo
    duel_id = number_duel(ari, sam, unit="drinks", target=20, length=2)
    backdate(db, duel_id, 3)
    r = ari.post(f"/duels/{duel_id}/rematch", {"kind": "same"})
    assert (r.json()["unit"], r.json()["target"]) == ("drinks", 20)
