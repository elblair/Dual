"""Duel rules. Mirrors app/src/data/mockSource.ts (the opt-in mock) so both behave the same way."""

import base64
import binascii
import math
import re
import secrets
import threading
from collections import Counter
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models import Checkin, CheckinPhoto, Duel, EmailCode, Purchase, RestDay, User
from app.progression import (
    TIERS,
    TROPHY_BY_ID,
    XP_PER_CHECKIN,
    XP_PER_CONFIRMED_FRIEND_CHECKIN,
    XP_PER_DUEL_WON,
    level_for,
    next_level_for,
    next_tier_for,
    rest_days_for,
    tier_for,
)
from app.schemas import (
    ActivityOut,
    DuelOut,
    GroupsOut,
    LeaderRowOut,
    PendingOut,
    PersonOut,
    PhotoOut,
    RivalOut,
    ResultOut,
    StatsOut,
    TierOut,
    UserHitOut,
)

DEFAULT_LENGTH_DAYS = 7
MIN_LENGTH_DAYS = 1
MAX_LENGTH_DAYS = 365
GOAL_MAX = 60  # characters, after trimming
TIMES_PER_WEEK_RANGE = (2, 6)  # "N times a week"; once a week is frequency "weekly" and every day is "daily"
UNIT_MAX = 24  # characters, after trimming ("miles", "pages")
TARGET_MAX = 100_000
AMOUNT_MAX = 10_000  # one log in a number duel ("5.5 miles")
ACTIVITY_LIMIT = 6  # check-ins shown in "Recent check-ins"
PHOTO_MAX_BYTES = 2_000_000  # after decoding; the app sends about 100-300 KB
CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"  # no 0/O/1/I/L


class DomainError(Exception):
    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.message = message
        self.status = status


_clock_lock = threading.Lock()
_last_now = datetime.min


def utcnow() -> datetime:
    """Naive UTC, used for every timestamp column.

    Strictly increasing within the process: some clocks (Windows) tick every ~15 ms, and rows created in the same tick
    would otherwise tie, which makes "newest first" ordering unreliable.
    """
    global _last_now
    with _clock_lock:
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        if now <= _last_now:
            now = _last_now + timedelta(microseconds=1)
        _last_now = now
        return now


def _iso(dt: datetime | None) -> str | None:
    return (dt.isoformat() + "Z") if dt else None


BIO_MAX = 160  # characters, after trimming
INTERESTS_MAX = 12
AVATAR_MAX = 800  # characters (an encoded avatar look: every slot and color picker fits)
CITY_MAX = 60  # characters, after trimming
DELETED_NAME = "Deleted user"  # how someone who deleted their account shows up in their friends' duels
_INTEREST_ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,31}$")
_AVATAR = re.compile(r"^[A-Za-z0-9=,|:._-]*$")


def interests_of(user: User) -> list[str]:
    return user.interests.split(",") if user.interests else []


def update_profile(user: User, provided: dict) -> None:
    """Change only the profile fields that were sent. Empty text or null clears a field."""
    if "bio" in provided:
        bio = (provided["bio"] or "").strip()
        if len(bio) > BIO_MAX:
            raise DomainError(f"Keep your bio under {BIO_MAX} characters.", status=422)
        user.bio = bio or None
    if "interests" in provided:
        ids: list[str] = []
        for raw in provided["interests"] or []:
            interest = raw.strip().lower()
            if not _INTEREST_ID.match(interest):
                raise DomainError("One of your interests is not valid.", status=422)
            if interest not in ids:
                ids.append(interest)
        if len(ids) > INTERESTS_MAX:
            raise DomainError(f"Pick up to {INTERESTS_MAX} interests.", status=422)
        user.interests = ",".join(ids) or None
    if "avatar" in provided:
        avatar = (provided["avatar"] or "").strip()
        if len(avatar) > AVATAR_MAX or not _AVATAR.match(avatar):
            raise DomainError("That avatar is not valid.", status=422)
        user.avatar = avatar or None
    if provided.get("show_on_explore") is not None:
        user.show_on_explore = bool(provided["show_on_explore"])
    if provided.get("show_on_habits") is not None:
        user.show_on_habits = bool(provided["show_on_habits"])
    if "city" in provided:
        city = " ".join((provided["city"] or "").split())
        if len(city) > CITY_MAX:
            raise DomainError(f"Keep your city under {CITY_MAX} characters.", status=422)
        user.city = city or None


def title_of(user: User) -> str | None:
    """The title text someone wears (from a trophy), or None."""
    rule = TROPHY_BY_ID.get(user.title or "")
    return rule.title if rule and user.deleted_at is None else None


def display_name(user: User) -> str:
    return DELETED_NAME if user.deleted_at is not None else user.name


def delete_account(db: Session, user: User) -> None:
    """Delete my account. Duels my friends had with me stay (they show me as "Deleted user"); everything personal goes.
    - pending invites I sent or received are deleted (nobody can accept them any more)
    - active and paused duels end as a forfeit by me, so the friend gets the win now instead of waiting for the end
    - name, email, password and profile are wiped and my sign-up code is removed; the email can sign up again
    The row itself stays because duels, check-ins and rest days point at it."""
    for duel in duels_of(db, user):  # duels_of catches each duel up with the clock first
        if duel.status == "pending":
            db.delete(duel)
        elif duel.status in ("active", "paused"):
            finish(duel, forfeited_by=_side(duel, user))
        for checkin in duel.checkins:  # my photos are personal: removed, the check-ins themselves stay in the history
            if checkin.user_id == user.id and checkin.has_photo:
                checkin.photo = None
                checkin.has_photo = False
    code = db.get(EmailCode, user.id)
    if code is not None:
        db.delete(code)
    for purchase in db.scalars(select(Purchase).where(Purchase.user_id == user.id)).all():
        db.delete(purchase)
    from app import habits  # habits imports logic, so not at the top

    habits.forget(db, user)
    from app import chat  # chat imports logic too

    chat.forget(db, user)
    user.name = ""
    user.email = None
    user.password_hash = None
    user.email_verified_at = None
    user.bio = None
    user.interests = None
    user.avatar = None
    user.city = None
    user.title = None
    user.deleted_at = utcnow()


def clean_goal(goal: str | None) -> str | None:
    """None stays None (the suggestion). Otherwise trim and tidy the spaces; it must not be empty or longer than GOAL_MAX."""
    if goal is None:
        return None
    text = " ".join(goal.split())
    if not text:
        raise DomainError("Write a goal, or keep the suggestion.", status=422)
    if len(text) > GOAL_MAX:
        raise DomainError(f"Keep your goal under {GOAL_MAX} characters.", status=422)
    return text


@dataclass(frozen=True)
class DuelSettings:
    """What the creator chose for a duel besides hobby, minutes and goal. The defaults are how every duel worked before."""

    frequency: str = "daily"  # daily | weekly | perWeek
    times_per_week: int | None = None  # only with perWeek
    verification: str = "mutual"  # mutual | photo | honor
    mode: str = "compete"  # compete | together
    unit: str | None = None  # what is counted, e.g. "miles"
    target: int | None = None  # per period, only with a unit


def clean_settings(s: DuelSettings) -> DuelSettings:
    """Check the combination and tidy the unit. (The schema already limits frequency, verification and mode to known values.)"""
    low, high = TIMES_PER_WEEK_RANGE
    if s.frequency == "perWeek":
        if s.times_per_week is None or not low <= s.times_per_week <= high:
            raise DomainError(f"Pick between {low} and {high} check-ins a week.", status=422)
    elif s.times_per_week is not None:
        raise DomainError("Check-ins per week only applies when you pick “times a week”.", status=422)

    unit = " ".join(s.unit.split()) if s.unit is not None else None
    if unit is not None and not unit:
        unit = None
    if unit is not None and len(unit) > UNIT_MAX:
        raise DomainError(f"Keep the unit under {UNIT_MAX} characters.", status=422)
    if s.target is not None:
        if unit is None:
            raise DomainError("Add what you are counting (like miles) to set a target.", status=422)
        if not 1 <= s.target <= TARGET_MAX:
            raise DomainError(f"Pick a target between 1 and {TARGET_MAX}.", status=422)
    return DuelSettings(s.frequency, s.times_per_week, s.verification, s.mode, unit, s.target)


def per_week_of(duel: Duel) -> int | None:
    """Check-ins allowed in each week: 1 (weekly), N (perWeek), or None for a daily duel (one a day instead)."""
    if duel.frequency == "weekly":
        return 1
    if duel.frequency == "perWeek" and duel.times_per_week:
        return duel.times_per_week
    return None


def week_quotas(duel: Duel) -> list[int]:
    """Check-ins due in each week of a weekly or N-times-a-week duel. Weeks count from the start (days 0-6, 7-13, ...);
    a last partial week allows no more check-ins than it has days (a 10-day duel 5 times a week: [5, 3])."""
    per_week = per_week_of(duel) or 0
    return [min(per_week, min(7, duel.length_days - start)) for start in range(0, duel.length_days, 7)]


def slots_of(duel: Duel) -> int:
    """How many check-ins a player can make in the whole duel (the dots): one per day when daily, otherwise the sum of the
    weekly quotas (a 30-day duel 3 times a week: 3 + 3 + 3 + 3 + 2 = 14)."""
    return duel.length_days if per_week_of(duel) is None else sum(week_quotas(duel))


def settings_of(duel: Duel) -> DuelSettings:
    return DuelSettings(duel.frequency, duel.times_per_week, duel.verification, duel.mode, duel.unit, duel.target)


def easier_goal(goal: str | None, old_minutes: int, new_minutes: int) -> str | None:
    """The goal text for an "easier win": a written goal that mentions the old minutes gets the new number; otherwise it is kept."""
    if goal is None:
        return None
    return re.sub(rf"(?<!\d){old_minutes}(?!\d)", str(new_minutes), goal, count=1)


def easier_minutes(minutes: int) -> int:
    """The lighter goal offered after a duel: half the minutes, rounded down to 5, never below 5."""
    return max(5, (minutes // 2) // 5 * 5)


def make_code(db: Session) -> str:
    while True:
        code = "".join(secrets.choice(CODE_ALPHABET) for _ in range(4))
        if db.scalar(select(Duel.id).where(Duel.invite_code == code)) is None:
            return code


# ---------------------------------------------------------------- views


def person_for(user: User, viewer_id: str | None) -> PersonOut:
    return PersonOut(
        id=user.id,
        name=display_name(user),
        tone="you" if user.id == viewer_id else "opponent",
        deleted=user.deleted_at is not None,
        avatar=user.avatar,
        title=title_of(user),
    )


def _other_id(duel: Duel, viewer_id: str | None) -> str | None:
    """The other player from this viewer's point of view (the creator, for anyone who is not the creator)."""
    return duel.opponent_id if viewer_id is not None and duel.creator_id == viewer_id else duel.creator_id


def build_view(db: Session, duel: Duel, viewer: User | None) -> DuelOut:
    """A duel from one person's point of view. viewer=None is someone looking up an invite code before signing in."""
    viewer_id = viewer.id if viewer else None
    is_creator = viewer_id is not None and duel.creator_id == viewer_id
    their_id = _other_id(duel, viewer_id)
    is_player = viewer_id is not None and viewer_id in (duel.creator_id, duel.opponent_id)

    creator = db.get(User, duel.creator_id)
    other = db.get(User, their_id) if their_id else None

    my_days = sorted(c.day_index for c in duel.checkins if is_player and c.user_id == viewer_id)
    their_days = sorted(c.day_index for c in duel.checkins if c.user_id == their_id and c.confirmed)
    pending = [c for c in duel.checkins if is_player and c.user_id == their_id and not c.confirmed]
    their_pending = None
    if pending:
        latest = max(pending, key=lambda c: c.day_index)
        their_pending = PendingOut(
            minutes=latest.minutes, note=latest.note, amount=latest.amount, day_index=latest.day_index, photo=latest.has_photo
        )
    my_total = their_total = None
    if duel.unit is not None:
        my_total = _total(c for c in duel.checkins if is_player and c.user_id == viewer_id)
        their_total = _total(c for c in duel.checkins if c.user_id == their_id and c.confirmed)
    my_rest = sorted(r.day_index for r in duel.rest_days if is_player and r.user_id == viewer_id)
    newest_first = sorted(duel.checkins, key=lambda c: (c.created_at, c.id or 0), reverse=True)[:ACTIVITY_LIMIT] if is_player else []
    activity = [
        ActivityOut(
            who="me" if c.user_id == viewer_id else "them",
            minutes=c.minutes,
            note=c.note,
            created_at=_iso(c.created_at),
            confirmed=c.confirmed,
            day_index=c.day_index,
            photo=c.has_photo,
            amount=c.amount,
        )
        for c in newest_first
    ]

    result = None
    if duel.status == "finished":
        winner = None
        if duel.winner == "tie":
            winner = "tie"
        elif duel.winner:
            winner = "me" if (duel.winner == "creator") == is_creator else "them"
        forfeited = None
        if duel.forfeited_by:
            forfeited = "me" if (duel.forfeited_by == "creator") == is_creator else "them"
        mine = completed(duel, viewer_id) if is_player else None
        theirs = completed(duel, their_id) if their_id else None
        together = None
        if mine is not None and theirs is not None:
            together = "both" if mine and theirs else "me" if mine else "them" if theirs else "neither"
        result = ResultOut(winner=winner, forfeited_by=forfeited, completed=together)

    paused_until = _iso(duel.paused_at + timedelta(days=7)) if duel.paused_at else None
    proposer_id = duel.creator_id if duel.verification_by == "creator" else duel.opponent_id
    my_declined_day = duel.creator_declined_day if is_creator else duel.opponent_declined_day

    return DuelOut(
        id=str(duel.id),
        hobby_id=duel.hobby_id,
        minutes=duel.minutes,
        goal=duel.goal,
        length_days=duel.length_days,
        slots=slots_of(duel),
        frequency=duel.frequency,
        times_per_week=duel.times_per_week,
        verification=duel.verification,
        verification_proposed_by="me" if viewer_id is not None and viewer_id == proposer_id else "them",
        declined_today=is_player and my_declined_day == duel.today and duel.today not in my_days,
        mode=duel.mode,
        unit=duel.unit,
        target=duel.target,
        my_total=my_total,
        their_total=their_total,
        custom_hobby=duel.custom_hobby,
        status=duel.status,
        opponent=person_for(other, viewer_id) if other else None,
        creator=person_for(creator, viewer_id),
        viewer_is_creator=is_creator,
        invite_code=duel.invite_code if duel.status == "pending" else None,
        find_partner=bool(duel.find_partner),
        my_stake=(duel.creator_stake if is_creator else duel.opponent_stake) or 0,
        their_stake=(duel.opponent_stake if is_creator else duel.creator_stake) or 0,
        started_at=None if duel.status == "pending" else _iso(duel.started_at),
        today=duel.today,
        my_days=my_days,
        their_days=their_days,
        my_rest_days=my_rest,
        rest_left=0
        if duel.frequency != "daily"
        else max(0, (rest_days_for(xp_for(db, viewer)) if is_player else rest_days_for(0)) - len(my_rest)),
        their_pending=their_pending,
        activity=activity,
        paused_until=paused_until,
        result=result,
    )


# ---------------------------------------------------------------- the day clock


def _confirm_all(duel: Duel) -> None:
    for c in duel.checkins:
        c.confirmed = True


def finish(duel: Duel, forfeited_by: str | None = None) -> None:
    """End the duel. forfeited_by is 'creator' or 'opponent'."""
    _confirm_all(duel)
    duel.status = "finished"
    duel.today = duel.length_days
    duel.paused_at = None
    duel.forfeited_by = forfeited_by
    if duel.mode == "together":
        duel.winner = None  # nobody wins; the Result says who completed the goal (completed())
    elif forfeited_by == "creator":
        duel.winner = "opponent"
    elif forfeited_by == "opponent":
        duel.winner = "creator"
    else:
        # A yes/no duel counts check-ins; a number duel compares totals (the higher total wins).
        if duel.unit is None:
            a = sum(1 for c in duel.checkins if c.user_id == duel.creator_id)
            b = sum(1 for c in duel.checkins if c.user_id == duel.opponent_id)
        else:
            a = _total(c for c in duel.checkins if c.user_id == duel.creator_id)
            b = _total(c for c in duel.checkins if c.user_id == duel.opponent_id)
        duel.winner = "creator" if a > b else "opponent" if a < b else "tie"


def step_day(duel: Duel) -> None:
    """Move to the next day: everything pending is confirmed, and the last day ends the duel."""
    _confirm_all(duel)
    duel.today += 1
    if duel.today > duel.length_days - 1:
        finish(duel)


def settle(db: Session, duel: Duel, now: datetime | None = None) -> None:
    """Catch the stored day up with the clock. Only active duels move."""
    if duel.status != "active":
        return
    now = now or utcnow()
    target = min(duel.length_days, int((now - duel.started_at).total_seconds() // 86400))
    while duel.status == "active" and duel.today < target:
        step_day(duel)


# ---------------------------------------------------------------- queries


def duels_of(db: Session, user: User) -> list[Duel]:
    """My duels, newest first: the ones I started and the ones I was invited to (pending invites included)."""
    rows = db.scalars(
        select(Duel).where(or_(Duel.creator_id == user.id, Duel.opponent_id == user.id)).order_by(Duel.id.desc())
    ).all()
    for d in rows:
        settle(db, d)
    return list(rows)


def get_duel(db: Session, duel_id: int, user: User) -> Duel:
    duel = db.get(Duel, duel_id)
    if duel is None or user.id not in (duel.creator_id, duel.opponent_id):
        raise DomainError("Duel not found.", status=404)
    settle(db, duel)
    return duel


def get_duel_by_code(db: Session, code: str) -> Duel:
    duel = db.scalar(select(Duel).where(Duel.invite_code == code.strip().upper(), Duel.status == "pending"))
    if duel is None:
        raise DomainError("We couldn’t find that code. Check it and try again.", status=404)
    return duel


def _side(duel: Duel, user: User) -> str:
    return "creator" if duel.creator_id == user.id else "opponent"


def _email_hint(email: str) -> str:
    local, _, domain = email.partition("@")
    return f"{local[:1]}***@{domain}"


def search_users(db: Session, user: User, query: str, limit: int = 10) -> list[UserHitOut]:
    """Real accounts whose name contains the text, or whose email starts with it. Never includes me."""
    q = query.strip().lower()
    if len(q) < 2:
        return []
    rows = db.scalars(
        select(User)
        .where(
            User.id != user.id,
            User.email.is_not(None),
            User.deleted_at.is_(None),
            or_(func.lower(User.name).contains(q, autoescape=True), func.lower(User.email).startswith(q, autoescape=True)),
        )
        .order_by(func.lower(User.name), User.id)
        .limit(limit)
    ).all()
    together = finished_together(db, user)
    return [
        UserHitOut(id=u.id, name=u.name, email_hint=_email_hint(u.email or ""), level=level_for(together[u.id]), avatar=u.avatar)
        for u in rows
    ]


def finished_together(db: Session, user: User) -> Counter[str]:
    """How many FINISHED duels I have had with each person (friendship levels are computed from this)."""
    count: Counter[str] = Counter()
    for d in duels_of(db, user):
        other = _other_id(d, user.id)
        if d.status == "finished" and other:
            count[other] += 1
    return count


# ---------------------------------------------------------------- actions


def _same(column, value):
    """SQL "column equals value", where None means IS NULL."""
    return column.is_(None) if value is None else column == value


def create_duel(
    db: Session,
    user: User,
    hobby_id: str,
    minutes: int,
    friend_id: str | None,
    goal: str | None = None,
    settings: DuelSettings | None = None,
    custom_hobby: str | None = None,
    length_days: int = DEFAULT_LENGTH_DAYS,
    find_partner: bool = False,
    stake: int = 0,
) -> Duel:
    """Start a duel. It stays pending until the other person accepts: a person picked from search sees it under
    "Pending invites", anyone else enters the invite code. Creating the same pending challenge again returns the existing one."""
    if not 5 <= minutes <= 240:
        raise DomainError("Pick between 5 and 240 minutes a day.")
    custom_hobby = (custom_hobby or "").strip() or None
    if hobby_id == "custom" and not custom_hobby:
        raise DomainError("Type a name for your hobby.")
    if hobby_id != "custom":
        custom_hobby = None
    if not MIN_LENGTH_DAYS <= length_days <= MAX_LENGTH_DAYS:
        raise DomainError(f"Choose a length between {MIN_LENGTH_DAYS} and {MAX_LENGTH_DAYS} days.")
    goal = clean_goal(goal)
    settings = clean_settings(settings or DuelSettings())
    if find_partner and friend_id:
        raise DomainError("Search for a partner is for when you haven't picked someone.")
    friend = None
    if friend_id:
        friend = db.get(User, friend_id)
        if friend is None:
            raise DomainError("We couldn’t find that person.", status=404)
        if friend.deleted_at is not None:
            raise DomainError("This person deleted their account, so they can’t be challenged.", status=409)
        if friend.id == user.id:
            raise DomainError("You can’t challenge yourself.")

    # Asking again for the same pending challenge (a retry after a cancelled share sheet, a double tap) gives back the
    # same duel and the same invite code instead of piling up duplicates.
    same_friend = Duel.opponent_id.is_(None) if friend is None else Duel.opponent_id == friend.id
    existing = db.scalar(
        select(Duel)
        .where(Duel.creator_id == user.id, Duel.status == "pending", Duel.hobby_id == hobby_id, Duel.minutes == minutes,
               Duel.length_days == length_days, same_friend,
               _same(Duel.goal, goal),
               _same(Duel.custom_hobby, custom_hobby),
               Duel.frequency == settings.frequency, _same(Duel.times_per_week, settings.times_per_week),
               Duel.verification == settings.verification, Duel.mode == settings.mode,
               _same(Duel.unit, settings.unit), _same(Duel.target, settings.target), Duel.find_partner == find_partner, Duel.creator_stake == stake)
        .order_by(Duel.id.desc())
    )
    if existing is not None:
        return existing

    now = utcnow()
    duel = Duel(
        hobby_id=hobby_id,
        minutes=minutes,
        goal=goal,
        custom_hobby=custom_hobby,
        length_days=length_days,
        frequency=settings.frequency,
        times_per_week=settings.times_per_week,
        verification=settings.verification,
        mode=settings.mode,
        unit=settings.unit,
        target=settings.target,
        status="pending",
        creator_id=user.id,
        opponent_id=friend.id if friend else None,
        find_partner=find_partner,
        creator_stake=stake,
        invite_code=make_code(db),
        started_at=now,
        today=0,
        created_at=now,
    )
    db.add(duel)
    db.flush()
    return duel


def cancel_invite(db: Session, duel_id: int, user: User) -> None:
    """Delete a pending duel I created (a named invite or a code nobody has used). Nothing else can be deleted."""
    duel = db.get(Duel, duel_id)
    if duel is None or user.id not in (duel.creator_id, duel.opponent_id):
        raise DomainError("Duel not found.", status=404)
    if duel.creator_id != user.id:
        raise DomainError("Only the person who sent the invite can cancel it.", status=403)
    if duel.status != "pending":
        raise DomainError("Only an invite that has not been accepted can be cancelled.")
    db.delete(duel)


def _answer_turn(duel: Duel, user: User) -> None:
    """Check that it is this user's turn to answer the verification on a pending duel: the invited friend answers the
    creator's proposal, the creator answers the friend's suggestion."""
    if duel.status != "pending":
        raise DomainError("This duel was already accepted.")
    if duel.verification_by == "opponent":
        if duel.creator_id != user.id:
            raise DomainError("Waiting for your friend to answer your suggestion.", status=409)
        return
    if duel.creator_id == user.id:
        raise DomainError("You can’t accept your own challenge. Send the code to a friend.")
    if duel.opponent_id and duel.opponent_id != user.id:
        raise DomainError("This invite is for someone else.", status=403)


def suggest_verification(db: Session, duel: Duel, user: User, method: str) -> Duel:
    """Suggest a different verification method instead of accepting. Back and forth: the other side then accepts it (the
    duel starts) or suggests another. Someone with the code of an open invite becomes its invited friend by suggesting."""
    _answer_turn(duel, user)
    if method == duel.verification:
        raise DomainError("That is already the method. Accept it, or pick a different one.")
    if duel.creator_id != user.id:
        duel.opponent_id = user.id
        duel.verification_by = "opponent"
    else:
        duel.verification_by = "creator"
    duel.verification = method
    return duel


def accept_duel(db: Session, duel: Duel, user: User, stake: int = 0) -> Duel:
    """Accept the pending duel with its current verification method. Usually the invited friend; the creator when the
    friend suggested a different method. A bet is mutual: the friend accepting matches it, or calls it off for both
    (stake 0). When the creator accepts the friend's suggestion, nobody matched the bet, so it is off."""
    _answer_turn(duel, user)
    if duel.creator_id != user.id:
        duel.opponent_id = user.id
        if duel.creator_stake and stake not in (0, duel.creator_stake):
            raise DomainError(f"Match the {duel.creator_stake}-coin bet, or accept without it.")
        if not stake:
            duel.creator_stake = 0
        duel.opponent_stake = stake
    else:
        duel.creator_stake = 0
        duel.opponent_stake = 0
    duel.status = "active"
    duel.started_at = utcnow()
    duel.today = 0
    return duel


def completed(duel: Duel, user_id: str | None) -> bool | None:
    """Together duels: did this player complete the goal? A yes/no duel: every check-in done (rest days count as allowed
    days off; whoever forfeits did not complete it). A number duel: the shared total of both players reached the target
    (then both or neither completed it). None in a Compete duel, and in a Together number duel without a target."""
    if duel.mode != "together" or user_id is None:
        return None
    if duel.unit is not None:
        return None if duel.target is None else _total(duel.checkins) >= duel.target
    if duel.forfeited_by and (duel.forfeited_by == "creator") == (duel.creator_id == user_id):
        return False
    done = sum(1 for c in duel.checkins if c.user_id == user_id)
    if per_week_of(duel) is None:
        rests = sum(1 for r in duel.rest_days if r.user_id == user_id)
        return done + rests >= duel.length_days
    return done >= slots_of(duel)


def _total(checkins) -> float:
    """The sum of the amounts logged (number duels), rounded to 2 decimals so 0.1 + 0.2 shows as 0.3."""
    return round(sum(c.amount or 0 for c in checkins), 2)


def clean_amount(duel: Duel, amount: float | None) -> float | None:
    """The amount of a check-in: required in a number duel (more than 0, at most AMOUNT_MAX, 2 decimals), not allowed in
    a yes/no duel."""
    if duel.unit is None:
        if amount is not None:
            raise DomainError("This duel doesn’t track a number.", status=422)
        return None
    if amount is None:
        raise DomainError(f"Add how many {duel.unit} to check in.", status=422)
    if not math.isfinite(amount) or not 0 < amount <= AMOUNT_MAX:
        raise DomainError(f"Pick a number between 0 and {AMOUNT_MAX:,}.", status=422)
    amount = round(amount, 2)
    if amount <= 0:
        raise DomainError(f"Pick a number between 0 and {AMOUNT_MAX:,}.", status=422)
    return amount


def _active_today(duel: Duel) -> None:
    if duel.status != "active":
        raise DomainError("This duel is not active.")
    if duel.today > duel.length_days - 1:
        raise DomainError("This duel is over.")


def _check_in_allowed(duel: Duel, user: User) -> None:
    _active_today(duel)
    if any(c.user_id == user.id and c.day_index == duel.today for c in duel.checkins):
        raise DomainError("You already checked in today.")
    if any(r.user_id == user.id and r.day_index == duel.today for r in duel.rest_days):
        raise DomainError("You took a rest day today.")
    if sum(1 for c in duel.checkins if c.user_id == user.id) >= slots_of(duel):
        raise DomainError("You have done all your check-ins for this duel.")
    if per_week_of(duel) is not None:
        week = duel.today // 7
        if sum(1 for c in duel.checkins if c.user_id == user.id and c.day_index // 7 == week) >= week_quotas(duel)[week]:
            raise DomainError("You have done all your check-ins for this week.")


def _set_declined_day(duel: Duel, side: str, day: int | None) -> None:
    if side == "creator":
        duel.creator_declined_day = day
    else:
        duel.opponent_declined_day = day


def _add_checkin(duel: Duel, user: User, has_photo: bool = False) -> Checkin:
    # The honor system needs no confirmation: a check-in counts at once. Mutual and photo wait for the friend.
    checkin = Checkin(
        user_id=user.id,
        day_index=duel.today,
        confirmed=duel.verification == "honor",
        minutes=duel.minutes,
        note="",
        has_photo=has_photo,
        created_at=utcnow(),
    )
    duel.checkins.append(checkin)
    _set_declined_day(duel, _side(duel, user), None)
    return checkin


def check_in(db: Session, duel: Duel, user: User, amount: float | None = None) -> Duel:
    """The one-tap check-in (mutual and honor duels). A photo duel needs check_in_photo. In a number duel it logs an
    amount, and logging again the same day adds to that day's check-in (with mutual confirm the friend confirms the new
    total)."""
    if duel.verification == "photo":
        _active_today(duel)
        raise DomainError("This duel uses photo check-ins: add a photo to check in.")
    amount = clean_amount(duel, amount)
    mine = next((c for c in duel.checkins if c.user_id == user.id and c.day_index == duel.today), None)
    if amount is not None and mine is not None:
        _active_today(duel)
        if mine.amount is not None and mine.amount + amount > AMOUNT_MAX:
            raise DomainError(f"That’s more than {AMOUNT_MAX:,} {duel.unit} in a day.", status=422)
        mine.amount = round((mine.amount or 0) + amount, 2)
        mine.confirmed = duel.verification == "honor"
        return duel
    _check_in_allowed(duel, user)
    _add_checkin(duel, user).amount = amount
    return duel


def decode_photo(image: str) -> tuple[bytes, str]:
    """The base64 image the app sent, checked: a real JPEG, PNG or WebP under PHOTO_MAX_BYTES. Returns (bytes, type)."""
    if image.startswith("data:"):
        image = image.split(",", 1)[-1]
    try:
        data = base64.b64decode(image, validate=True)
    except (binascii.Error, ValueError):
        raise DomainError("That photo could not be read. Try another one.", status=422)
    if len(data) > PHOTO_MAX_BYTES:
        raise DomainError("That photo is too large. Try another one.", status=413)
    if data.startswith(b"\xff\xd8\xff"):
        return data, "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return data, "image/png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return data, "image/webp"
    raise DomainError("Only JPEG, PNG or WebP photos can be used.", status=422)


def check_in_photo(db: Session, duel: Duel, user: User, image: str, amount: float | None = None) -> Duel:
    """Check in with a photo (photo duels). The friend looks at it and accepts or declines it. In a number duel the photo
    comes with the amount (one photo a day)."""
    _check_in_allowed(duel, user)
    if duel.verification != "photo":
        raise DomainError("This duel doesn’t use photo check-ins.")
    amount = clean_amount(duel, amount)
    data, content_type = decode_photo(image)
    checkin = _add_checkin(duel, user, has_photo=True)
    checkin.amount = amount
    checkin.photo = CheckinPhoto(content_type=content_type, data=data, created_at=utcnow())
    return duel


def decline_friend(db: Session, duel: Duel, user: User) -> Duel:
    """Decline the friend's photo check-in that is waiting for me. It is removed (the photo too), so it doesn't count,
    and the friend sees it was declined and can retake it the same day."""
    if duel.status != "active":
        raise DomainError("This duel is not active.")
    if duel.verification != "photo":
        raise DomainError("Only photo check-ins can be declined.")
    other = duel.opponent_id if duel.creator_id == user.id else duel.creator_id
    pending = [c for c in duel.checkins if c.user_id == other and not c.confirmed]
    if not pending:
        raise DomainError("There is no check-in waiting for you.")
    latest = max(pending, key=lambda c: c.day_index)
    duel.checkins.remove(latest)
    _set_declined_day(duel, "opponent" if duel.creator_id == user.id else "creator", latest.day_index)
    return duel


def photo_for(db: Session, duel: Duel, user: User, day: int, who: str) -> PhotoOut:
    """The photo of my check-in or my friend's on a given day."""
    owner = user.id if who == "me" else (duel.opponent_id if duel.creator_id == user.id else duel.creator_id)
    checkin = next((c for c in duel.checkins if c.user_id == owner and c.day_index == day), None)
    if checkin is None or not checkin.has_photo or checkin.photo is None:
        raise DomainError("Photo not found.", status=404)
    return PhotoOut(content_type=checkin.photo.content_type, data=base64.b64encode(checkin.photo.data).decode("ascii"))


def add_check_in_details(db: Session, duel: Duel, user: User, minutes: int, note: str) -> Duel:
    """Set the minutes and the note on MY check-in for today. The one-tap check-in stays the default; this is optional.
    Not allowed once the friend has confirmed it (the friend confirmed what they saw)."""
    if duel.status != "active":
        raise DomainError("This duel is not active.")
    if not 1 <= minutes <= 240:
        raise DomainError("Pick between 1 and 240 minutes.")
    mine = next((c for c in duel.checkins if c.user_id == user.id and c.day_index == duel.today), None)
    if mine is None:
        raise DomainError("Check in first, then add details.")
    if mine.confirmed:
        raise DomainError("Your friend already confirmed this check-in, so it can't be changed.")
    mine.minutes = minutes
    mine.note = " ".join(note.split())[:200]
    return duel


def confirm_friend(db: Session, duel: Duel, user: User) -> Duel:
    other = duel.opponent_id if duel.creator_id == user.id else duel.creator_id
    for c in duel.checkins:
        if c.user_id == other:
            c.confirmed = True
    return duel


def rest_day(db: Session, duel: Duel, user: User) -> Duel:
    if duel.status != "active":
        raise DomainError("This duel is not active.")
    if duel.frequency != "daily":
        raise DomainError("Rest days are only for daily duels. In this one you pick the days yourself.")
    mine = [r for r in duel.rest_days if r.user_id == user.id]
    if len(mine) >= rest_days_for(xp_for(db, user)):
        raise DomainError("No rest days left this week.")
    if any(r.day_index == duel.today for r in mine) or any(c.user_id == user.id and c.day_index == duel.today for c in duel.checkins):
        raise DomainError("Today is already logged.")
    duel.rest_days.append(RestDay(user_id=user.id, day_index=duel.today))
    return duel


def pause_duel(db: Session, duel: Duel, user: User) -> Duel:
    if duel.status != "active":
        raise DomainError("Only an active duel can be paused.")
    duel.status = "paused"
    duel.paused_at = utcnow()
    return duel


def resume_duel(db: Session, duel: Duel, user: User) -> Duel:
    if duel.status != "paused" or duel.paused_at is None:
        raise DomainError("This duel is not paused.")
    now = utcnow()
    # Frozen time does not count: push the start forward by the pause length.
    duel.started_at = duel.started_at + (now - duel.paused_at)
    duel.paused_at = None
    duel.status = "active"
    return duel


def forfeit_duel(db: Session, duel: Duel, user: User) -> Duel:
    if duel.status not in ("active", "paused"):
        raise DomainError("This duel can’t be forfeited.")
    finish(duel, forfeited_by=_side(duel, user))
    return duel


def rematch(db: Session, old: Duel, user: User, kind: str) -> Duel:
    """Another duel with the same friend (they get a pending invite again)."""
    if old.status != "finished":
        raise DomainError("You can start a rematch once this duel is over.")
    other = old.opponent_id if old.creator_id == user.id else old.creator_id
    minutes = easier_minutes(old.minutes) if kind == "easier" else old.minutes
    goal = easier_goal(old.goal, old.minutes, minutes) if kind == "easier" else old.goal
    return create_duel(db, user, old.hobby_id, minutes, other, goal, settings_of(old), old.custom_hobby, old.length_days)


# ---------------------------------------------------------------- stats and groups (all computed from the database)


def _streak(duel: Duel, user_id: str) -> int:
    """Consecutive check-in days in this duel up to today (or yesterday, if today is not checked in yet)."""
    if duel.status not in ("active", "paused"):
        return 0
    days = {c.day_index for c in duel.checkins if c.user_id == user_id}
    if duel.frequency != "daily":
        # Days off are part of the plan here, so a streak is the check-ins made, kept while every week's quota is met:
        # each finished week must be complete, and this week's days left (today included, if not checked in) must be
        # enough for the check-ins this week still owes.
        quotas = week_quotas(duel)
        week = min(duel.today // 7, len(quotas) - 1)
        per_week_done = Counter(d // 7 for d in days)
        if any(per_week_done[w] < quotas[w] for w in range(week)):
            return 0
        week_end = min((week + 1) * 7, duel.length_days)
        days_left = week_end - duel.today - (1 if duel.today in days else 0)
        return len(days) if quotas[week] - per_week_done[week] <= days_left else 0
    cursor = duel.today if duel.today in days else duel.today - 1
    run = 0
    while cursor >= 0 and cursor in days:
        run += 1
        cursor -= 1
    return run


def _won(duel: Duel, user: User) -> bool:
    return duel.status == "finished" and bool(duel.winner) and duel.winner != "tie" and ((duel.winner == "creator") == (duel.creator_id == user.id))


def xp_from(duels: list[Duel], user: User) -> int:
    """XP from my duels (pending ones do not count): my check-ins, my friend's confirmed check-ins, duels won (and
    Together duels completed).
    Rates are in progression.py. A friend's check-in counts once it is confirmed (by my tap or at day rollover)."""
    xp = 0
    for d in duels:
        if d.status == "pending":
            continue
        other = _other_id(d, user.id)
        xp += XP_PER_CHECKIN * sum(1 for c in d.checkins if c.user_id == user.id)
        xp += XP_PER_CONFIRMED_FRIEND_CHECKIN * sum(1 for c in d.checkins if c.user_id == other and c.confirmed)
        # A Together duel has no winner: completing it earns the same XP as a win (it is not counted as a win).
        if _won(d, user) or (d.status == "finished" and completed(d, user.id)):
            xp += XP_PER_DUEL_WON
    return xp


def xp_for(db: Session, user: User) -> int:
    return xp_from(duels_of(db, user), user)


def stats_for(db: Session, user: User) -> StatsOut:
    duels = duels_of(db, user)
    won = 0
    days = 0
    streak = 0
    since = utcnow() - timedelta(days=14)
    recent: list[str] = []
    for d in duels:
        if d.status == "pending":
            continue
        mine = [c for c in d.checkins if c.user_id == user.id]
        days += len(mine)
        recent += [_iso(c.created_at) for c in mine if c.created_at >= since]
        streak = max(streak, _streak(d, user.id))
        if _won(d, user):
            won += 1
    xp = xp_from(duels, user)
    tier = tier_for(xp)
    upcoming = next_tier_for(xp)
    progress = 1.0 if upcoming is None else (xp - tier.min_xp) / (upcoming.min_xp - tier.min_xp)
    return StatsOut(
        duels_won=won,
        days_checked_in=days,
        current_streak=streak,
        recent_check_ins=sorted(recent),
        xp=xp,
        tier=tier.name,
        next_tier=upcoming.name if upcoming else None,
        xp_to_next=(upcoming.min_xp - xp) if upcoming else None,
        progress=round(progress, 4),
        rest_days_per_duel=tier.rest_days_per_duel,
        tiers=[TierOut(name=t.name, min_xp=t.min_xp, perk=t.perk, reached=xp >= t.min_xp) for t in TIERS],
    )


def groups_for(db: Session, user: User) -> GroupsOut:
    """People I have dueled with (head-to-head record) and a wins leaderboard among us, from real duels."""
    rivals: dict[str, RivalOut] = {}
    for d in duels_of(db, user):
        other_id = _other_id(d, user.id)
        if d.status == "pending" or not other_id:
            continue
        other = db.get(User, other_id)
        row = rivals.setdefault(
            other_id, RivalOut(person=person_for(other, user.id), duels=0, wins=0, losses=0, ties=0, active=0, finished=0, level=None, next_level=None, duels_to_next_level=None)
        )
        row.duels += 1
        if d.status == "finished":
            row.finished += 1
            if d.winner is None:
                pass  # a Together duel: no win, loss or tie
            elif d.winner == "tie":
                row.ties += 1
            elif (d.winner == "creator") == (d.creator_id == user.id):
                row.wins += 1
            else:
                row.losses += 1
        else:
            row.active += 1

    for row in rivals.values():
        row.level = level_for(row.finished)
        upcoming_level = next_level_for(row.finished)
        row.next_level, row.duels_to_next_level = upcoming_level if upcoming_level else (None, None)

    ids = {user.id, *rivals}
    # Duels between other people only move forward when one of them opens the app: catch them up before counting wins.
    for other_duel in db.scalars(select(Duel).where(Duel.status == "active", or_(Duel.creator_id.in_(ids), Duel.opponent_id.in_(ids)))):
        settle(db, other_duel)
    db.flush()  # settled duels must be visible to the query below (autoflush is off)
    wins: Counter[str] = Counter()
    finished = db.scalars(
        select(Duel).where(Duel.status == "finished", or_(Duel.creator_id.in_(ids), Duel.opponent_id.in_(ids)))
    ).all()
    for d in finished:
        winner_id = d.creator_id if d.winner == "creator" else d.opponent_id if d.winner == "opponent" else None
        if winner_id in ids:
            wins[winner_id] += 1

    board = []
    for uid in ids:
        person = db.get(User, uid)
        board.append(
            LeaderRowOut(
                id=uid,
                name=display_name(person),
                tone="you" if uid == user.id else "opponent",
                wins=wins[uid],
                is_you=uid == user.id,
                avatar=person.avatar,
                title=title_of(person),
            )
        )
    board.sort(key=lambda r: (-r.wins, r.name))
    ordered = sorted(rivals.values(), key=lambda r: (-r.active, -r.duels, r.person.name))
    return GroupsOut(rivals=ordered, leaderboard=board)
