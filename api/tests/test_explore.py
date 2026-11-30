"""Explore: people you may know, trending hobbies and the live duals feed, all computed from real accounts and duels."""

from datetime import timedelta

from app.models import User


def explore(player):
    r = player.get("/explore")
    assert r.status_code == 200, r.text
    return r.json()


def interests(player, ids):
    r = player.patch("/me", {"interests": ids})
    assert r.status_code == 200, r.text


def duel_between(a, b, hobby="guitar"):
    d = a.challenge(b, hobby=hobby)
    b.accept(d["id"])
    return d


def make_old(db, *players):
    """Pretend the accounts were made long ago, so they don't count as 'New on Dual'."""
    for p in players:
        u = db.get(User, p.id)
        u.created_at = u.created_at - timedelta(days=60)
    db.commit()


def test_explore_needs_a_token(client):
    assert client.get("/explore").status_code == 401


def test_a_new_account_sees_an_empty_explore(player):
    assert explore(player) == {"people": [], "trending": [], "feed": [], "openDuels": []}


# ---------------------------------------------------------------- people you may know


def test_people_who_share_interests_come_first(make_player, db):
    me, kim, lou, max_ = make_player("Me"), make_player("Kim"), make_player("Lou"), make_player("Max")
    make_old(db, kim, lou, max_)
    interests(me, ["guitar", "running"])
    interests(kim, ["running", "guitar"])
    interests(lou, ["guitar"])
    interests(max_, ["cooking"])

    people = explore(me)["people"]
    assert [p["name"] for p in people] == ["Kim", "Lou", "Max"]  # Max shares nothing and isn't new: anyone comes last
    assert people[0]["sharedInterests"] == ["guitar", "running"]  # in my order
    assert people[0]["mutualCount"] == 0 and people[0]["isNew"] is False
    assert "@" in people[0]["emailHint"]


def test_friends_of_friends_show_with_the_friend_in_common(make_player, db):
    me, sam, kim = make_player("Me"), make_player("Sam"), make_player("Kim")
    make_old(db, kim)
    duel_between(me, sam)
    duel_between(sam, kim, hobby="running")

    people = explore(me)["people"]
    assert [p["name"] for p in people] == ["Kim"]  # Sam is already a rival, so not suggested
    assert people[0]["mutualCount"] == 1 and people[0]["mutualName"] == "Sam"


def test_a_pending_invite_hides_the_person_but_is_not_a_friendship(make_player, db):
    me, sam, kim = make_player("Me"), make_player("Sam"), make_player("Kim")
    make_old(db, sam, kim)
    me.challenge(sam)
    kim.challenge(sam)
    # Sam is hidden (I invited them); Kim isn't a friend of a friend through a pending invite, so just "anyone"
    people = explore(me)["people"]
    assert [p["name"] for p in people] == ["Kim"] and people[0]["mutualCount"] == 0


def test_new_accounts_fill_in_when_nothing_is_shared(make_player):
    me, newbie = make_player("Me"), make_player("Newbie")
    people = explore(me)["people"]
    assert [p["name"] for p in people] == ["Newbie"] and people[0]["isNew"] is True


def test_people_who_hide_from_explore_or_deleted_their_account_are_left_out(make_player):
    me, shy, gone = make_player("Me"), make_player("Shy"), make_player("Gone")
    assert shy.patch("/me", {"showOnExplore": False}).json()["showOnExplore"] is False
    assert gone.client.delete("/me", headers=gone.headers).status_code == 204
    assert explore(me)["people"] == []


# ---------------------------------------------------------------- trending


def test_trending_counts_live_duals_per_hobby(make_player):
    a, b, c, d = make_player("A"), make_player("B"), make_player("C"), make_player("D")
    duel_between(a, b, hobby="running")
    duel_between(c, d, hobby="running")
    duel_between(a, c, hobby="guitar")
    a.challenge(d, hobby="cooking")  # pending: not trending

    trending = explore(a)["trending"]
    assert [(t["hobbyId"], t["activeDuals"], t["players"]) for t in trending] == [("running", 2, 4), ("guitar", 1, 2)]


# ---------------------------------------------------------------- live duals feed


def test_the_feed_shows_other_peoples_live_duals_with_confirmed_progress(make_player):
    me, a, b = make_player("Me"), make_player("Ana"), make_player("Ben")
    d = duel_between(a, b, hobby="running")
    a.post(f"/duels/{d['id']}/checkin")
    b.post(f"/duels/{d['id']}/checkin")
    b.post(f"/duels/{d['id']}/confirm")  # Ben confirms Ana's check-in; Ben's own is not confirmed yet

    feed = explore(me)["feed"]
    assert len(feed) == 1
    item = feed[0]
    assert item["hobbyId"] == "running" and item["day"] == 1 and item["lengthDays"] == 7
    assert [(p["name"], p["done"]) for p in item["players"]] == [("Ana", 1), ("Ben", 0)]


def test_my_own_duals_and_hidden_players_are_not_in_the_feed(make_player):
    me, a, b, c = make_player("Me"), make_player("Ana"), make_player("Ben"), make_player("Cy")
    duel_between(me, a)
    duel_between(b, c)
    c.patch("/me", {"showOnExplore": False})
    assert explore(me)["feed"] == []
    assert explore(a)["feed"] == []  # Ben vs Cy is hidden because Cy hid


def test_show_on_explore_is_on_by_default_and_can_be_switched_back_on(player):
    assert player.me["showOnExplore"] is True
    player.patch("/me", {"showOnExplore": False})
    assert player.patch("/me", {"showOnExplore": True}).json()["showOnExplore"] is True


def test_custom_hobbies_do_not_trend_but_show_their_name_in_the_feed(make_player):
    me, a, b = make_player("Me"), make_player("Ana"), make_player("Ben")
    d = a.post("/duels", {"hobbyId": "custom", "customHobby": "Chess", "minutes": 20, "friendId": b.id}).json()
    b.accept(d["id"])
    data = explore(me)
    assert data["trending"] == []
    assert data["feed"][0]["customHobby"] == "Chess"


# ---------------------------------------------------------------- search for a partner


def post_for_partner(player, hobby="guitar"):
    r = player.post("/duels", {"hobbyId": hobby, "minutes": 20, "friendId": None, "findPartner": True})
    assert r.status_code == 200, r.text
    return r.json()


def test_a_duel_posted_for_a_partner_shows_on_everyone_elses_explore(make_player):
    me, kim = make_player("Me"), make_player("Kim")
    d = post_for_partner(kim)
    assert d["findPartner"] and d["status"] == "pending"
    [open_duel] = explore(me)["openDuels"]
    assert open_duel["id"] == d["id"] and open_duel["creator"]["name"] == "Kim" and open_duel["hobbyId"] == "guitar"
    assert explore(kim)["openDuels"] == []  # not my own


def test_anyone_can_accept_and_then_it_is_gone(make_player):
    me, kim, lou = make_player("Me"), make_player("Kim"), make_player("Lou")
    d = post_for_partner(kim)
    accepted = me.accept(d["id"])
    assert accepted["status"] == "active" and accepted["opponent"]["name"] == "Kim"  # from my side, the other player
    assert explore(lou)["openDuels"] == []
    assert lou.post(f"/duels/{d['id']}/accept").status_code == 400


def test_a_partner_post_is_not_for_a_named_friend(duo):
    ari, sam = duo
    r = ari.post("/duels", {"hobbyId": "guitar", "minutes": 20, "friendId": sam.id, "findPartner": True})
    assert r.status_code == 400


def test_a_cancelled_post_disappears(make_player):
    me, kim = make_player("Me"), make_player("Kim")
    d = post_for_partner(kim)
    assert kim.client.delete(f"/duels/{d['id']}", headers=kim.headers).status_code == 204
    assert explore(me)["openDuels"] == []
