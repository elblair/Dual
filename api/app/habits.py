"""Community habits (Explore): big, simple daily habits anyone can join at any time ("Read 20 pages a day"), each with a
leaderboard of everyone in it. The list of habits is a fixed catalog like the hobbies (never fake people or progress);
members and their daily check-ins are real and stored (habit_members, habit_checkins).

Days are the person's own calendar days: the app sends its local date, and the server accepts it if it is within a day
of the server's (UTC) date, so a check-in late in the evening counts for that evening's day."""

from dataclasses import dataclass
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.logic import DomainError, interests_of, person_for, utcnow
from app.models import HabitCheckin, HabitMember, User
from app.schemas import HabitDetailOut, HabitOut, HabitRowOut

WEEK_DAYS = 7
FACES = 4  # faces on a habit card


@dataclass(frozen=True)
class Habit:
    id: str
    title: str
    # Catalog hobby ids (app/src/data/catalog.ts) it suits, to show the ones matching my interests first.
    hobbies: tuple[str, ...]


HABITS: tuple[Habit, ...] = (
    Habit("read-20-pages", "Read 20 pages a day", ("reading", "studying", "writing")),
    Habit("walk-30", "Walk 30 minutes a day", ("running", "cycling", "stretching")),
    Habit("move-20", "Work out for 20 minutes", ("gym", "running", "cycling", "swimming", "yoga")),
    Habit("run-a-mile", "Run a mile a day", ("running",)),
    Habit("yoga-10", "10 minutes of yoga", ("yoga", "stretching", "meditation")),
    Habit("stretch-5", "Stretch for 5 minutes", ("stretching", "yoga", "gym")),
    Habit("meditate-10", "Meditate for 10 minutes", ("meditation", "journaling", "yoga")),
    Habit("journal", "Write in a journal", ("journaling", "writing", "meditation")),
    Habit("write-200", "Write 200 words", ("writing", "journaling")),
    Habit("practice-15", "Practice your instrument 15 minutes", ("guitar", "piano", "drums", "singing")),
    Habit("sing-10", "Sing for 10 minutes", ("singing",)),
    Habit("language-10", "10 minutes of a new language", ("spanish", "french", "japanese", "mandarin", "german")),
    Habit("draw-daily", "Draw something every day", ("drawing", "crafts")),
    Habit("photo-a-day", "Take a photo a day", ("photography", "drawing")),
    Habit("make-something", "Make something with your hands", ("crafts", "drawing", "baking")),
    Habit("code-30", "Code for 30 minutes", ("coding", "studying")),
    Habit("study-25", "Study for 25 minutes", ("studying", "coding", "reading", "spanish", "french", "japanese", "mandarin", "german")),
    Habit("cook-at-home", "Cook a meal at home", ("cooking", "baking")),
    Habit("water-8", "Drink 8 glasses of water", ("gym", "running", "yoga", "meditation")),
    Habit("screen-free-hour", "One screen-free hour", ("reading", "meditation", "journaling", "crafts")),
)
HABIT_BY_ID = {h.id: h for h in HABITS}


def _day(text: str | None) -> date:
    """The person's local date, checked against the server's: never more than a day away."""
    server = utcnow().date()
    if not text:
        return server
    try:
        day = date.fromisoformat(text)
    except ValueError:
        raise DomainError("That date doesn't look right.", status=422)
    if abs((day - server).days) > 1:
        raise DomainError("That date is too far from today.", status=422)
    return day


def _habit(habit_id: str) -> Habit:
    habit = HABIT_BY_ID.get(habit_id)
    if habit is None:
        raise DomainError("That habit doesn't exist.", status=404)
    return habit


def _streak(days: set[date], today: date) -> int:
    """Days in a row up to today, or up to yesterday when today isn't checked in yet."""
    day = today if today in days else today - timedelta(days=1)
    n = 0
    while day in days:
        n += 1
        day -= timedelta(days=1)
    return n


def _members(db: Session, habit_id: str) -> list[HabitMember]:
    return list(db.scalars(select(HabitMember).where(HabitMember.habit_id == habit_id)).all())


def _days(db: Session, habit_id: str, user_id: str) -> set[date]:
    return set(db.scalars(select(HabitCheckin.day).where(HabitCheckin.habit_id == habit_id, HabitCheckin.user_id == user_id)).all())


def _summary(db: Session, habit: Habit, user: User, today: date, matches: bool) -> HabitOut:
    members = [m for m in _members(db, habit.id) if (u := db.get(User, m.user_id)) is not None and u.deleted_at is None]
    joined = any(m.user_id == user.id for m in members)
    # faces: me first if I'm in, then the newest members who show on habit leaderboards
    shown = [db.get(User, m.user_id) for m in sorted(members, key=lambda m: (m.user_id != user.id, -m.joined_at.timestamp()))]
    faces = [person_for(u, user.id) for u in shown if u.id == user.id or u.show_on_habits][:FACES]
    mine = _days(db, habit.id, user.id) if joined else set()
    return HabitOut(
        id=habit.id,
        title=habit.title,
        hobby_ids=list(habit.hobbies),
        members=len(members),
        joined=joined,
        checked_in_today=today in mine,
        my_streak=_streak(mine, today),
        matches_interests=matches,
        faces=faces,
    )


def habits_for(db: Session, user: User, today_text: str | None) -> list[HabitOut]:
    """Every habit; the ones that suit my interests first, then the most joined."""
    today = _day(today_text)
    mine = set(interests_of(user))
    rows = [_summary(db, h, user, today, bool(mine & set(h.hobbies))) for h in HABITS]
    order = {h.id: i for i, h in enumerate(HABITS)}
    rows.sort(key=lambda r: (not r.joined, not r.matches_interests, -r.members, order[r.id]))
    return rows


def habit_detail(db: Session, user: User, habit_id: str, today_text: str | None) -> HabitDetailOut:
    """A habit with its full leaderboard: every member, their streak, days this week and days in all."""
    habit = _habit(habit_id)
    today = _day(today_text)
    week_start = today - timedelta(days=WEEK_DAYS - 1)
    rows: list[HabitRowOut] = []
    for m in _members(db, habit.id):
        person = db.get(User, m.user_id)
        if person is None or person.deleted_at is not None:
            continue
        if person.id != user.id and not person.show_on_habits:
            continue  # Settings: hidden from habit leaderboards (still counted as a member)
        days = _days(db, habit.id, person.id)
        rows.append(
            HabitRowOut(
                person=person_for(person, user.id),
                streak=_streak(days, today),
                week=sum(1 for d in days if week_start <= d <= today),
                total=len(days),
                checked_in_today=today in days,
                is_you=person.id == user.id,
            )
        )
    rows.sort(key=lambda r: (-r.week, -r.streak, -r.total, r.person.name.lower()))
    summary = _summary(db, habit, user, today, bool(set(interests_of(user)) & set(habit.hobbies)))
    return HabitDetailOut(**summary.model_dump(), leaderboard=rows)


def join(db: Session, user: User, habit_id: str) -> None:
    _habit(habit_id)
    if db.scalar(select(HabitMember).where(HabitMember.habit_id == habit_id, HabitMember.user_id == user.id)) is None:
        db.add(HabitMember(habit_id=habit_id, user_id=user.id, joined_at=utcnow()))
        db.flush()


def leave(db: Session, user: User, habit_id: str) -> None:
    """Leave a habit: off its leaderboard. My check-ins stay, so rejoining keeps my history."""
    _habit(habit_id)
    for m in db.scalars(select(HabitMember).where(HabitMember.habit_id == habit_id, HabitMember.user_id == user.id)).all():
        db.delete(m)


def check_in(db: Session, user: User, habit_id: str, day_text: str | None) -> None:
    _habit(habit_id)
    day = _day(day_text)
    if db.scalar(select(HabitMember).where(HabitMember.habit_id == habit_id, HabitMember.user_id == user.id)) is None:
        raise DomainError("Join this habit to check in.", status=409)
    exists = db.scalar(select(HabitCheckin).where(HabitCheckin.habit_id == habit_id, HabitCheckin.user_id == user.id, HabitCheckin.day == day))
    if exists is not None:
        raise DomainError("You already checked in today.", status=409)
    # The day comes from the phone and may be a day either side of the server's UTC date. Never going back before my latest
    # check-in keeps that window from counting two days at once (today, then "yesterday" or "tomorrow").
    latest = max(_days(db, habit_id, user.id), default=None)
    if latest is not None and day < latest:
        raise DomainError("You already checked in for a later day.", status=409)
    db.add(HabitCheckin(habit_id=habit_id, user_id=user.id, day=day, created_at=utcnow()))
    db.flush()


def forget(db: Session, user: User) -> None:
    """Deleting my account: off every habit and my habit check-ins gone."""
    for row in db.scalars(select(HabitMember).where(HabitMember.user_id == user.id)).all():
        db.delete(row)
    for row in db.scalars(select(HabitCheckin).where(HabitCheckin.user_id == user.id)).all():
        db.delete(row)
