"""The avatar look: stored as the app encodes it, checked only for length and characters, and shown to other people."""

from sqlalchemy import create_engine

from app.logic import AVATAR_MAX
from app.migrate import widen_columns

LOOK = "hair=hair3,bangs=bangs2,eyes=eyes1,top=top2|skin=f1c8aa,hair=46301e,top=6e1023"


def edit(player, **body):
    return player.patch("/me", body)


def test_a_look_is_saved_and_read_back(player):
    assert edit(player, avatar=LOOK).json()["avatar"] == LOOK
    assert player.get("/me").json()["avatar"] == LOOK


def test_a_look_with_other_characters_is_refused(player):
    assert edit(player, avatar="hair=<script>").status_code == 422
    assert edit(player, avatar="a b").status_code == 422


def test_a_look_can_be_as_long_as_the_limit(player):
    assert AVATAR_MAX >= 800
    assert edit(player, avatar="a" * AVATAR_MAX).status_code == 200


def test_my_friend_sees_my_look_on_our_duel_in_search_and_on_the_leaderboard(duo):
    ari, sam = duo
    edit(ari, avatar=LOOK)
    d = ari.challenge(sam)
    sam.accept(d["id"])
    assert sam.duel(d["id"])["opponent"]["avatar"] == LOOK
    hits = sam.get("/users/search?q=ari").json()
    assert hits[0]["avatar"] == LOOK
    board = sam.get("/groups").json()["leaderboard"]
    assert {r["name"]: r["avatar"] for r in board}["Ari"] == LOOK


def test_widening_does_nothing_on_sqlite():
    assert widen_columns(create_engine("sqlite://")) == []
