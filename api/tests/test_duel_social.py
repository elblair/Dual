"""Honor check-ins, mutual bets, chat, proposals to change a duel, and someone's profile."""

from tests.test_progression import finished_duel

def start(duo, **settings):
    ari, sam = duo
    d = ari.post("/duels", {"hobbyId": "guitar", "minutes": 20, "friendId": sam.id, **settings}).json()
    sam.accept(d["id"])
    return d["id"]


def test_honor_check_ins_count_right_away(duo):
    ari, sam = duo
    did = start(duo, verification="honor")
    ari.post(f"/duels/{did}/checkin", {})
    view = sam.get(f"/duels/{did}").json()
    assert view["theirDays"] == [0] and view["theirPending"] is None


def test_the_one_accepting_matches_the_bet_or_calls_it_off(duo, db):
    ari, sam = duo
    finished_duel(db, ari, sam, winner="creator", checkins_a=2)
    finished_duel(db, sam, ari, winner="creator", checkins_a=2)
    d = ari.post("/duels", {"hobbyId": "piano", "minutes": 20, "friendId": sam.id, "stake": 25}).json()
    assert sam.post(f"/duels/{d['id']}/accept", {"stake": 10}).status_code == 400
    r = sam.post(f"/duels/{d['id']}/accept", {"stake": 0})
    assert r.json()["myStake"] == 0 and r.json()["theirStake"] == 0  # called off for both
    d2 = ari.post("/duels", {"hobbyId": "drums", "minutes": 20, "friendId": sam.id, "stake": 25}).json()
    r = sam.post(f"/duels/{d2['id']}/accept", {"stake": 25})
    assert r.json()["myStake"] == 25 and r.json()["theirStake"] == 25
    # Sam suggests another way to check in instead of accepting: nobody matched the bet, so it is off once Ari accepts
    d3 = ari.post("/duels", {"hobbyId": "running", "minutes": 20, "friendId": sam.id, "stake": 25}).json()
    assert sam.post(f"/duels/{d3['id']}/suggest", {"verification": "honor"}).status_code == 200
    r = ari.post(f"/duels/{d3['id']}/accept", {})
    assert r.status_code == 200, r.text
    assert r.json()["myStake"] == 0 and r.json()["theirStake"] == 0


def test_chat_between_the_two_players(duo, make_player):
    ari, sam = duo
    did = start(duo)
    r = ari.post(f"/duels/{did}/messages", {"text": "  you got this  "})
    assert r.status_code == 200 and r.json()[0]["text"] == "you got this" and r.json()[0]["mine"]
    assert sam.get(f"/duels/{did}/messages").json()[0]["mine"] is False
    stranger = make_player("Kim")
    assert stranger.get(f"/duels/{did}/messages").status_code == 404


def test_proposals_change_the_duel_when_accepted(duo):
    ari, sam = duo
    did = start(duo)
    msgs = ari.post(f"/duels/{did}/proposals", {"change": "minutes", "value": 30}).json()
    pid = msgs[-1]["id"]
    assert msgs[-1]["status"] == "open" and msgs[-1]["kind"] == "proposal"
    assert ari.post(f"/duels/{did}/proposals/{pid}/accept").status_code == 400  # my own
    sam.post(f"/duels/{did}/proposals/{pid}/accept")
    assert ari.get(f"/duels/{did}").json()["minutes"] == 30
    msgs = sam.post(f"/duels/{did}/proposals", {"change": "length", "value": 14}).json()
    ari.post(f"/duels/{did}/proposals/{msgs[-1]['id']}/decline")
    assert ari.get(f"/duels/{did}").json()["lengthDays"] == 7
    msgs = sam.post(f"/duels/{did}/proposals", {"change": "pause"}).json()
    ari.post(f"/duels/{did}/proposals/{msgs[-1]['id']}/accept")
    assert ari.get(f"/duels/{did}").json()["status"] == "paused"


def test_bad_proposals_are_refused(duo):
    ari, sam = duo
    did = start(duo)
    assert ari.post(f"/duels/{did}/proposals", {"change": "length", "value": 7}).status_code == 422  # already 7 days
    assert ari.post(f"/duels/{did}/proposals", {"change": "length", "value": 0}).status_code == 422
    assert ari.post(f"/duels/{did}/proposals", {"change": "minutes", "value": 0}).status_code == 422


def test_any_duel_length_can_be_suggested(duo):
    """Duels can be any length (1-365 days), so a suggestion is not limited to the quick picks."""
    ari, sam = duo
    did = start(duo)
    msgs = ari.post(f"/duels/{did}/proposals", {"change": "length", "value": 21}).json()
    sam.post(f"/duels/{did}/proposals/{msgs[-1]['id']}/accept")
    assert ari.get(f"/duels/{did}").json()["lengthDays"] == 21


def test_no_minutes_suggestion_in_a_number_duel(duo):
    ari, sam = duo
    did = start(duo, unit="miles")
    assert ari.post(f"/duels/{did}/proposals", {"change": "minutes", "value": 30}).status_code == 422


def test_a_profile_with_our_head_to_head(duo, db):
    ari, sam = duo
    finished_duel(db, ari, sam, winner="creator", checkins_a=2)
    p = ari.get(f"/users/{sam.id}/profile").json()
    assert p["person"]["name"] == "Sam" and p["myWins"] == 1 and p["theirWins"] == 0 and p["tier"] == "Bronze"
    assert ari.get("/users/nope/profile").status_code == 404


def test_together_duels_are_not_ties_on_a_profile(duo, db):
    ari, sam = duo
    d = finished_duel(db, ari, sam, winner=None)
    d.mode = "together"
    db.commit()
    p = ari.get(f"/users/{sam.id}/profile").json()
    assert (p["myWins"], p["theirWins"], p["ties"]) == (0, 0, 0)
    assert p["level"] is not None  # still counts for the friendship level


def test_the_city_only_shows_to_people_i_have_dueled_with(duo, make_player, db):
    ari, sam = duo
    sam.patch("/me", {"city": "Boulder"})
    stranger = make_player("Stranger")
    assert stranger.get(f"/users/{sam.id}/profile").json()["city"] is None
    assert sam.get(f"/users/{sam.id}/profile").json()["city"] == "Boulder"
    # a pending invite is not enough; an accepted duel is
    d = ari.post("/duels", {"hobbyId": "guitar", "minutes": 20, "friendId": sam.id}).json()
    assert ari.get(f"/users/{sam.id}/profile").json()["city"] is None
    sam.accept(d["id"])
    assert ari.get(f"/users/{sam.id}/profile").json()["city"] == "Boulder"
