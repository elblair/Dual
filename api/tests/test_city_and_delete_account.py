"""City on the profile (SCRUM-21) and Delete account (SCRUM-22).

Deleting an account keeps the duels friends had with the person (they show as "Deleted user") and wipes everything personal."""

import pytest
from sqlalchemy import create_engine, text

from app.logic import CITY_MAX, DELETED_NAME
from app.migrate import add_missing_columns
from app.models import Duel, EmailCode, User


def delete_me(player):
    return player.client.delete("/me", headers=player.headers)


# ---------------------------------------------------------------- city


def test_a_new_account_has_no_city(player):
    assert player.get("/me").json()["city"] is None


def test_the_city_is_saved_tidied_and_only_changes_when_sent(player, db):
    me = player.patch("/me", {"city": "  Boulder,   CO "}).json()
    assert me["city"] == "Boulder, CO"
    assert db.get(User, player.id).city == "Boulder, CO"
    assert player.patch("/me", {"bio": "Hi"}).json()["city"] == "Boulder, CO"  # untouched when not sent


@pytest.mark.parametrize("empty", [None, "", "   "])
def test_an_empty_or_null_city_clears_it(player, empty):
    player.patch("/me", {"city": "Denver"})
    assert player.patch("/me", {"city": empty}).json()["city"] is None


def test_a_too_long_city_is_refused(player):
    r = player.patch("/me", {"city": "x" * (CITY_MAX + 1)})
    assert r.status_code == 422 and "city" in r.json()["detail"]
    assert player.patch("/me", {"city": "x" * CITY_MAX}).status_code == 200


def test_an_older_database_gets_the_new_user_columns(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'old.db'}")
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE users (id VARCHAR(32) PRIMARY KEY, name VARCHAR(80), created_at TIMESTAMP)"))
    added = add_missing_columns(engine)
    assert "users.city" in added and "users.deleted_at" in added
    assert add_missing_columns(engine) == []  # safe to run again


# ---------------------------------------------------------------- delete account: the account itself


def test_delete_wipes_everything_personal_and_logs_out(player, db):
    player.patch("/me", {"bio": "Hi", "interests": ["guitar"], "avatar": "fox", "city": "Boulder"})
    r = delete_me(player)
    assert r.status_code == 204 and r.content == b""
    db.expire_all()
    row = db.get(User, player.id)
    assert row.deleted_at is not None
    assert (row.name, row.email, row.password_hash, row.bio, row.interests, row.avatar, row.city) == ("", None, None, None, None, None, None)
    assert db.get(EmailCode, player.id) is None
    # The token stops working, so the app falls back to signed out.
    assert player.get("/me").status_code == 401
    assert player.get("/duels").status_code == 401
    assert delete_me(player).status_code == 401


def test_after_deleting_you_cannot_log_in_but_the_email_can_sign_up_again(client, player):
    email = player.me["email"]
    delete_me(player)
    r = client.post("/auth/login", json={"email": email, "password": "hunter22"})
    assert r.status_code == 401
    r = client.post("/auth/register", json={"name": "Ari again", "email": email, "password": "hunter22"})
    assert r.status_code == 200
    me = r.json()["me"]
    assert me["id"] != player.id and me["name"] == "Ari again"


def test_delete_needs_a_session(client):
    assert client.delete("/me").status_code == 401


# ---------------------------------------------------------------- delete account: the friends' duels


def test_an_active_duel_ends_as_a_forfeit_and_the_friend_sees_deleted_user(active_duel):
    ari, sam, duel_id = active_duel
    sam.post(f"/duels/{duel_id}/checkin")
    delete_me(ari)
    d = sam.duel(duel_id)
    assert d["status"] == "finished"
    assert d["result"] == {"winner": "me", "forfeitedBy": "them", "completed": None}
    assert d["opponent"]["name"] == DELETED_NAME and d["opponent"]["deleted"] is True
    assert d["creator"]["name"] == DELETED_NAME  # ari created it
    assert d["myDays"] == [0]  # the friend's own history is kept


def test_a_paused_duel_ends_as_a_forfeit_too(active_duel):
    ari, sam, duel_id = active_duel
    sam.post(f"/duels/{duel_id}/pause")
    delete_me(sam)
    d = ari.duel(duel_id)
    assert d["status"] == "finished" and d["result"]["winner"] == "me"


def test_a_finished_duel_keeps_its_result(active_duel, db):
    ari, sam, duel_id = active_duel
    sam.post(f"/duels/{duel_id}/forfeit")  # ari wins
    delete_me(ari)
    d = sam.duel(duel_id)
    assert d["result"] == {"winner": "them", "forfeitedBy": "me", "completed": None}
    assert d["opponent"]["name"] == DELETED_NAME


def test_pending_invites_sent_or_received_are_removed(duo, make_player, db):
    ari, sam = duo
    kim = make_player("Kim")
    sent = ari.challenge(sam)
    received = kim.challenge(ari)
    open_code = ari.challenge(None, hobby="running")
    delete_me(ari)
    db.expire_all()
    for d in (sent, received, open_code):
        assert db.get(Duel, int(d["id"])) is None
    assert sam.duels() == [] and kim.duels() == []
    assert kim.get(f"/duels/by-code/{open_code['inviteCode']}").status_code == 404


def test_groups_keep_the_record_with_deleted_user(active_duel):
    ari, sam, duel_id = active_duel
    delete_me(ari)
    groups = sam.get("/groups").json()
    [rival] = groups["rivals"]
    assert rival["person"] == {"id": ari.id, "name": DELETED_NAME, "tone": "opponent", "deleted": True, "avatar": None, "title": None}
    assert (rival["wins"], rival["finished"]) == (1, 1)
    names = {row["name"] for row in groups["leaderboard"]}
    assert names == {"Sam", DELETED_NAME}


def test_a_deleted_person_cannot_be_found_or_challenged(active_duel):
    ari, sam, duel_id = active_duel
    sam.post(f"/duels/{duel_id}/forfeit")
    delete_me(ari)
    assert sam.get("/users/search?q=ari").json() == []
    r = sam.post("/duels", {"hobbyId": "guitar", "minutes": 20, "friendId": ari.id})
    assert r.status_code == 409 and "deleted" in r.json()["detail"]
    r = sam.post(f"/duels/{duel_id}/rematch", {"kind": "same"})
    assert r.status_code == 409


def test_other_people_are_untouched(duo, make_player):
    ari, sam = duo
    kim = make_player("Kim")
    d = sam.challenge(kim)
    kim.accept(d["id"])
    delete_me(ari)
    assert kim.duel(d["id"])["status"] == "active"
    assert kim.duel(d["id"])["opponent"]["name"] == "Sam"
    assert kim.duel(d["id"])["opponent"]["deleted"] is False
