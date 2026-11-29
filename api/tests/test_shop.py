"""The avatar shop: coins from real activity, items locked by rank, purchases stored."""

from app import progression as cfg
from tests.test_progression import finished_duel


def shop(player):
    r = player.get("/shop")
    assert r.status_code == 200, r.text
    return r.json()


def item(s, item_id):
    return next(i for i in s["items"] if i["id"] == item_id)


def test_a_new_account_has_no_coins_and_only_bronze_items_unlocked(player):
    s = shop(player)
    assert s["coins"] == 0 and s["tier"] == "Bronze"
    assert [i["id"] for i in s["items"]] == [i.id for i in cfg.SHOP]
    assert item(s, "top2")["unlocked"] and not item(s, "outer1")["unlocked"]
    assert not any(i["owned"] for i in s["items"])


def test_free_pieces_are_never_for_sale():
    for free in ("top1", "top3", "top6", "top9", "bottom1", "bottom2", "bottom11", "bottom12", "shoes1", "hat7", "hair1", "glasses1", "facialHair3"):
        assert free not in cfg.SHOP_BY_ID


def test_coins_come_from_check_ins_finished_duels_wins_and_trophies(duo, db):
    ari, sam = duo
    finished_duel(db, ari, sam, winner="creator", checkins_a=2)
    s = shop(ari)
    # 2 check-ins, a finished duel, a win, and two trophies (First Step, First Win)
    assert s["coins"] == 2 * cfg.COINS_PER_CHECKIN + cfg.COINS_PER_FINISHED_DUEL + cfg.COINS_PER_DUEL_WON + 2 * cfg.COINS_PER_TROPHY


def test_buying_spends_coins_and_owns_the_piece(duo, db):
    ari, sam = duo
    finished_duel(db, ari, sam, winner="creator", checkins_a=2)
    before = shop(ari)["coins"]
    r = ari.post("/shop/top2/buy")
    assert r.status_code == 200, r.text
    after = r.json()
    assert after["coins"] == before - cfg.SHOP_BY_ID["top2"].price
    assert item(after, "top2")["owned"]
    assert ari.post("/shop/top2/buy").status_code == 409


def test_not_enough_coins(player):
    r = player.post("/shop/top2/buy")
    assert r.status_code == 400 and "more coins" in r.json()["detail"]


def test_a_locked_rank_cannot_buy(duo, db):
    ari, sam = duo
    finished_duel(db, ari, sam, winner="creator", checkins_a=7)
    r = ari.post("/shop/dress3/buy")
    assert r.status_code == 403 and "Diamond" in r.json()["detail"]


def test_unknown_items_are_refused(player):
    assert player.post("/shop/nope/buy").status_code == 404


# ---------------------------------------------------------------- bets on yourself (coins only)


def test_a_bet_needs_the_coins(duo):
    ari, sam = duo
    r = ari.post("/duels", {"hobbyId": "guitar", "minutes": 20, "friendId": sam.id, "stake": 10})
    assert r.status_code == 400 and "coins" in r.json()["detail"]


def test_a_bet_must_be_an_allowed_amount_on_a_compete_duel(duo, db):
    ari, sam = duo
    finished_duel(db, ari, sam, winner="creator", checkins_a=2)
    assert ari.post("/duels", {"hobbyId": "guitar", "minutes": 20, "friendId": sam.id, "stake": 7}).status_code == 422
    r = ari.post("/duels", {"hobbyId": "guitar", "minutes": 20, "friendId": sam.id, "stake": 10, "mode": "together"})
    assert r.status_code == 400


def test_a_bet_is_held_then_won_or_lost(duo, db):
    from app.models import Duel

    ari, sam = duo
    finished_duel(db, ari, sam, winner="creator", checkins_a=2)
    before = shop(ari)["coins"]
    d = ari.post("/duels", {"hobbyId": "piano", "minutes": 20, "friendId": sam.id, "stake": 25}).json()
    assert d["myStake"] == 25 and d["theirStake"] == 0
    assert shop(ari)["coins"] == before - 25  # held while the duel runs
    duel = db.get(Duel, int(d["id"]))
    duel.status, duel.winner = "finished", "creator"
    db.commit()
    s = shop(ari)["coins"]
    # +25 for the bet, plus the usual finished-duel and win coins
    assert s == before + 25 + cfg.COINS_PER_FINISHED_DUEL + cfg.COINS_PER_DUEL_WON
    duel.winner = "opponent"
    db.commit()
    assert shop(ari)["coins"] == before - 25 + cfg.COINS_PER_FINISHED_DUEL


def test_accepting_with_a_bet(duo, db):
    ari, sam = duo
    finished_duel(db, sam, ari, winner="creator", checkins_a=2)  # Sam has coins
    d = ari.post("/duels", {"hobbyId": "piano", "minutes": 20, "friendId": sam.id}).json()
    r = sam.post(f"/duels/{d['id']}/accept", {"stake": 10})
    assert r.status_code == 200, r.text
    assert r.json()["myStake"] == 10 and ari.get(f"/duels/{d['id']}").json()["theirStake"] == 10
