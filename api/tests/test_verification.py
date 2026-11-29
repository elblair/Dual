"""Verification options (SCRUM-15): the creator proposes mutual / photo / honor, the friend accepts it or suggests another
(back and forth until one side accepts), and check-ins follow the agreed method."""

import base64

import pytest

from app.models import Checkin, CheckinPhoto, Duel
from tests.test_duels import backdate

JPEG = base64.b64encode(b"\xff\xd8\xff\xe0" + b"0" * 200).decode()
PNG = base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"0" * 200).decode()


def invite(ari, sam=None, verification="mutual"):
    r = ari.post("/duels", {"hobbyId": "guitar", "minutes": 20, "friendId": sam.id if sam else None, "verification": verification})
    assert r.status_code == 200, r.text
    return r.json()


def suggest(player, duel_id, method):
    return player.post(f"/duels/{duel_id}/suggest", {"verification": method})


def started(ari, sam, verification):
    d = invite(ari, sam, verification)
    sam.accept(d["id"])
    return d["id"]


def photo_check_in(player, duel_id, image=JPEG):
    return player.post(f"/duels/{duel_id}/checkin/photo", {"image": image})


# ---------------------------------------------------------------- agreeing on the method


def test_the_creator_proposes_and_the_friend_sees_it_is_theirs_to_answer(duo):
    ari, sam = duo
    d = invite(ari, sam, "photo")
    assert (d["verification"], d["verificationProposedBy"]) == ("photo", "me")
    mine = sam.duels()[0]
    assert (mine["verification"], mine["verificationProposedBy"]) == ("photo", "them")


def test_accepting_keeps_the_proposed_method(duo):
    ari, sam = duo
    d = invite(ari, sam, "honor")
    assert sam.accept(d["id"])["verification"] == "honor"


def test_suggesting_another_goes_back_to_the_creator_who_can_accept_it(duo):
    ari, sam = duo
    d = invite(ari, sam, "photo")
    r = suggest(sam, d["id"], "honor")
    assert r.status_code == 200 and r.json()["status"] == "pending"
    assert (r.json()["verification"], r.json()["verificationProposedBy"]) == ("honor", "me")
    # Now it is the creator's turn; the friend can't accept their own suggestion.
    assert sam.post(f"/duels/{d['id']}/accept").status_code == 409
    assert ari.duel(d["id"])["verificationProposedBy"] == "them"
    r = ari.post(f"/duels/{d['id']}/accept")
    assert r.status_code == 200 and (r.json()["status"], r.json()["verification"]) == ("active", "honor")
    assert sam.duel(d["id"])["status"] == "active"


def test_back_and_forth_until_one_side_accepts(duo):
    ari, sam = duo
    d = invite(ari, sam, "mutual")
    assert suggest(sam, d["id"], "photo").status_code == 200
    assert suggest(ari, d["id"], "honor").status_code == 200  # the creator counters
    assert suggest(ari, d["id"], "photo").status_code == 400  # not the creator's turn any more
    r = ari.post(f"/duels/{d['id']}/accept")
    assert r.status_code == 400  # the creator can't accept their own proposal
    assert sam.accept(d["id"])["verification"] == "honor"


def test_only_the_side_whose_turn_it_is_can_suggest(duo, make_player):
    ari, sam = duo
    d = invite(ari, sam, "mutual")
    assert suggest(ari, d["id"], "photo").status_code == 400  # the creator's own proposal stands until the friend answers
    assert suggest(make_player("Kim"), d["id"], "photo").status_code == 403  # someone else
    suggest(sam, d["id"], "photo")
    assert suggest(sam, d["id"], "honor").status_code == 409  # waiting for the creator now


def test_suggesting_the_same_method_is_refused(duo):
    ari, sam = duo
    d = invite(ari, sam, "photo")
    r = suggest(sam, d["id"], "photo")
    assert r.status_code == 400 and "already" in r.json()["detail"]


def test_an_unknown_method_is_refused(duo):
    ari, sam = duo
    d = invite(ari, sam)
    assert suggest(sam, d["id"], "video").status_code == 422


def test_someone_with_the_code_of_an_open_invite_can_suggest_and_becomes_the_friend(player, make_player):
    kim = make_player("Kim")
    d = invite(player, None, "photo")
    r = suggest(kim, d["id"], "mutual")
    assert r.status_code == 200 and r.json()["opponent"]["name"] == "Ari"  # from Kim's side, the other player
    assert player.duel(d["id"])["opponent"]["name"] == "Kim"  # the creator now sees Kim as the friend
    assert kim.duels()[0]["id"] == d["id"]
    other = make_player("Lee")
    assert other.post(f"/duels/{d['id']}/accept").status_code == 409  # waiting for the creator, not anyone else
    assert player.post(f"/duels/{d['id']}/accept").json()["verification"] == "mutual"


def test_no_suggestions_once_the_duel_started(duo):
    ari, sam = duo
    duel_id = started(ari, sam, "mutual")
    assert suggest(sam, duel_id, "honor").status_code == 400


# ---------------------------------------------------------------- honor


def test_an_honor_check_in_counts_at_once(duo):
    ari, sam = duo
    duel_id = started(ari, sam, "honor")
    ari.post(f"/duels/{duel_id}/checkin")
    assert sam.duel(duel_id)["theirDays"] == [0]
    assert sam.duel(duel_id)["theirPending"] is None


# ---------------------------------------------------------------- photo


def test_a_photo_duel_needs_a_photo(duo):
    ari, sam = duo
    duel_id = started(ari, sam, "photo")
    r = ari.post(f"/duels/{duel_id}/checkin")
    assert r.status_code == 400 and "photo" in r.json()["detail"]


def test_a_photo_check_in_is_stored_and_the_friend_can_view_it(duo, db):
    ari, sam = duo
    duel_id = started(ari, sam, "photo")
    r = photo_check_in(ari, duel_id)
    assert r.status_code == 200 and r.json()["myDays"] == [0]
    pending = sam.duel(duel_id)["theirPending"]
    assert pending["photo"] is True and pending["dayIndex"] == 0
    photo = sam.get(f"/duels/{duel_id}/photo/0?who=them").json()
    assert photo == {"contentType": "image/jpeg", "data": JPEG}
    assert ari.get(f"/duels/{duel_id}/photo/0?who=me").json()["data"] == JPEG
    assert sam.duel(duel_id)["activity"][0]["photo"] is True
    assert db.query(CheckinPhoto).count() == 1


def test_png_photos_work_too(duo):
    ari, sam = duo
    duel_id = started(ari, sam, "photo")
    photo_check_in(ari, duel_id, PNG)
    assert sam.get(f"/duels/{duel_id}/photo/0").json()["contentType"] == "image/png"


@pytest.mark.parametrize("image", ["not base64!!", base64.b64encode(b"GIF89a" + b"0" * 50).decode()])
def test_something_that_is_not_a_jpeg_png_or_webp_is_refused(duo, image):
    ari, sam = duo
    duel_id = started(ari, sam, "photo")
    assert photo_check_in(ari, duel_id, image).status_code == 422
    assert ari.duel(duel_id)["myDays"] == []


def test_a_photo_that_is_too_large_is_refused(duo):
    ari, sam = duo
    duel_id = started(ari, sam, "photo")
    big = base64.b64encode(b"\xff\xd8\xff" + b"0" * 2_100_000).decode()
    assert photo_check_in(ari, duel_id, big).status_code in (413, 422)


def test_strangers_cannot_see_the_photo(duo, make_player):
    ari, sam = duo
    duel_id = started(ari, sam, "photo")
    photo_check_in(ari, duel_id)
    assert make_player("Kim").get(f"/duels/{duel_id}/photo/0").status_code == 404


def test_photo_check_ins_are_only_for_photo_duels(duo):
    ari, sam = duo
    duel_id = started(ari, sam, "mutual")
    assert photo_check_in(ari, duel_id).status_code == 400


def test_accepting_the_photo_counts_it(duo):
    ari, sam = duo
    duel_id = started(ari, sam, "photo")
    photo_check_in(ari, duel_id)
    sam.post(f"/duels/{duel_id}/confirm")
    assert sam.duel(duel_id)["theirDays"] == [0]


def test_declining_removes_it_the_friend_sees_it_and_can_retake(duo, db):
    ari, sam = duo
    duel_id = started(ari, sam, "photo")
    photo_check_in(ari, duel_id)
    r = sam.post(f"/duels/{duel_id}/decline")
    assert r.status_code == 200 and r.json()["theirPending"] is None and r.json()["theirDays"] == []
    mine = ari.duel(duel_id)
    assert mine["myDays"] == [] and mine["declinedToday"] is True
    assert db.query(CheckinPhoto).count() == 0 and db.query(Checkin).count() == 0  # the photo is gone too
    # A retake the same day.
    assert photo_check_in(ari, duel_id).status_code == 200
    mine = ari.duel(duel_id)
    assert mine["myDays"] == [0] and mine["declinedToday"] is False


def test_declined_today_is_only_for_today(duo, db):
    ari, sam = duo
    duel_id = started(ari, sam, "photo")
    photo_check_in(ari, duel_id)
    sam.post(f"/duels/{duel_id}/decline")
    backdate(db, duel_id, 1)
    assert ari.duel(duel_id)["declinedToday"] is False


def test_decline_needs_a_waiting_photo_check_in(duo):
    ari, sam = duo
    duel_id = started(ari, sam, "photo")
    assert sam.post(f"/duels/{duel_id}/decline").status_code == 400


def test_only_photo_check_ins_can_be_declined(duo):
    ari, sam = duo
    duel_id = started(ari, sam, "mutual")
    ari.post(f"/duels/{duel_id}/checkin")
    r = sam.post(f"/duels/{duel_id}/decline")
    assert r.status_code == 400 and "photo" in r.json()["detail"]


def test_deleting_an_account_removes_their_photos_but_keeps_the_history(duo, db):
    ari, sam = duo
    duel_id = started(ari, sam, "photo")
    photo_check_in(ari, duel_id)
    sam.post(f"/duels/{duel_id}/confirm")
    ari.client.delete("/me", headers=ari.headers)
    assert db.query(CheckinPhoto).count() == 0
    d = sam.duel(duel_id)
    assert d["theirDays"] == [0] and d["activity"][0]["photo"] is False
    assert db.get(Duel, int(duel_id)).status == "finished"
