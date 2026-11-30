"""Explore: people you may know, trending hobbies and a feed of live duals. Everything is computed on read from real
accounts and duels; nothing here is stored. People who turned off Settings > "Show me on Explore" are left out."""

from collections import Counter, defaultdict
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.logic import _email_hint, _iso, interests_of, person_for, settle, slots_of, utcnow
from app.models import Duel, User
from app.schemas import ExploreOut, ExplorePersonOut, FeedDuelOut, FeedPlayerOut, OpenDuelOut, TrendingHobbyOut

PEOPLE_LIMIT = 10
TRENDING_LIMIT = 5
FEED_LIMIT = 10
# "New on Dual" fills the list when nobody shares an interest or a friend yet: accounts made in the last this-many days.
NEW_DAYS = 14
# One friend in common counts more than one interest in common.
MUTUAL_WEIGHT = 3
INTEREST_WEIGHT = 2
LIVE = ("active", "paused")


def explore_for(db: Session, user: User) -> ExploreOut:
    users = {u.id: u for u in db.scalars(select(User)).all()}
    duels = db.scalars(select(Duel).where(Duel.opponent_id.is_not(None))).all()
    return ExploreOut(
        people=_people(user, users, duels), trending=_trending(duels), feed=_feed(db, user, users, duels), open_duels=_open_duels(db, user, users)
    )


OPEN_LIMIT = 20


def _open_duels(db: Session, user: User, users: dict[str, User]) -> list[OpenDuelOut]:
    """Duels posted with "Search for a partner" that nobody has accepted yet, by anyone but me, newest first."""
    rows = db.scalars(
        select(Duel)
        .where(Duel.status == "pending", Duel.find_partner.is_(True), Duel.opponent_id.is_(None), Duel.creator_id != user.id)
        .order_by(Duel.created_at.desc(), Duel.id.desc())
        .limit(OPEN_LIMIT)
    ).all()
    out = []
    for d in rows:
        creator = users.get(d.creator_id)
        if creator is None or creator.deleted_at is not None:
            continue
        out.append(
            OpenDuelOut(
                id=str(d.id), hobby_id=d.hobby_id, custom_hobby=d.custom_hobby, minutes=d.minutes, goal=d.goal, length_days=d.length_days,
                frequency=d.frequency, times_per_week=d.times_per_week, mode=d.mode, unit=d.unit, target=d.target,
                creator=person_for(creator, user.id), posted_at=_iso(d.created_at) or "",
                invite_code=d.invite_code or "", verification=d.verification, stake=d.creator_stake or 0,
            )
        )
    return out


def _visible(u: User | None) -> bool:
    return u is not None and u.deleted_at is None and u.email is not None and u.show_on_explore


def _people(user: User, users: dict[str, User], duels: list[Duel]) -> list[ExplorePersonOut]:
    # Who has dualed whom (accepted duels only), and everyone I already have any duel with, pending included.
    friends: dict[str, set[str]] = defaultdict(set)
    known: set[str] = set()
    for d in duels:
        a, b = d.creator_id, d.opponent_id
        if user.id in (a, b):
            known.add(b if a == user.id else a)
        if d.status != "pending":
            friends[a].add(b)
            friends[b].add(a)
    mine = friends[user.id]
    my_interests = interests_of(user)
    cutoff = utcnow() - timedelta(days=NEW_DAYS)

    scored: list[tuple[int, float, ExplorePersonOut]] = []
    for c in users.values():
        if c.id == user.id or c.id in known or not _visible(c):
            continue
        theirs = set(interests_of(c))
        shared = [h for h in my_interests if h in theirs]
        mutual = sorted((i for i in mine & friends[c.id] if users[i].deleted_at is None), key=lambda i: users[i].name)
        score = MUTUAL_WEIGHT * len(mutual) + INTEREST_WEIGHT * len(shared)
        is_new = score == 0 and c.created_at >= cutoff
        # anyone else on Dual fills the list after the matches (a stranger can be a great partner)
        person = ExplorePersonOut(
            id=c.id,
            name=c.name,
            avatar=c.avatar,
            email_hint=_email_hint(c.email or ""),
            shared_interests=shared,
            mutual_count=len(mutual),
            mutual_name=users[mutual[0]].name if mutual else None,
            is_new=is_new,
        )
        scored.append((score + (1 if is_new else 0), c.created_at.timestamp(), person))
    # Best match first, then new accounts, then anyone; among equals, the newest account first.
    scored.sort(key=lambda row: (-row[0], -row[1]))
    return [row[2] for row in scored[:PEOPLE_LIMIT]]


def _trending(duels: list[Duel]) -> list[TrendingHobbyOut]:
    count: Counter[str] = Counter()
    players: dict[str, set[str]] = defaultdict(set)
    for d in duels:
        # custom hobbies are each different (their id is just "custom"), so they don't trend together
        if d.status in LIVE and d.hobby_id != "custom":
            count[d.hobby_id] += 1
            players[d.hobby_id].update((d.creator_id, d.opponent_id))
    ranked = sorted(count, key=lambda h: (-count[h], -len(players[h]), h))
    return [TrendingHobbyOut(hobby_id=h, active_duals=count[h], players=len(players[h])) for h in ranked[:TRENDING_LIMIT]]


def _feed(db: Session, user: User, users: dict[str, User], duels: list[Duel]) -> list[FeedDuelOut]:
    """Live duals of other people (not mine) where both players show on Explore, most recently started first."""
    rows = []
    for d in sorted(duels, key=lambda d: d.started_at, reverse=True):
        if d.status not in LIVE or user.id in (d.creator_id, d.opponent_id):
            continue
        a, b = users.get(d.creator_id), users.get(d.opponent_id)
        if not (_visible(a) and _visible(b)):
            continue
        settle(db, d)
        if d.status not in LIVE:
            continue

        def done(uid: str) -> int:
            return sum(1 for c in d.checkins if c.user_id == uid and c.confirmed)

        rows.append(
            FeedDuelOut(
                id=str(d.id),
                hobby_id=d.hobby_id,
                custom_hobby=d.custom_hobby,
                minutes=d.minutes,
                goal=d.goal,
                mode=d.mode,
                frequency=d.frequency,
                times_per_week=d.times_per_week,
                slots=slots_of(d),
                day=min(d.today, d.length_days - 1) + 1,
                length_days=d.length_days,
                players=[FeedPlayerOut(id=p.id, name=p.name, avatar=p.avatar, done=done(p.id)) for p in (a, b)],
            )
        )
        if len(rows) >= FEED_LIMIT:
            break
    return rows
