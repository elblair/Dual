"""Trophies and titles (SCRUM-26): what counts for each trophy, from my real duels and check-ins. Rules and goals are in
progression.TROPHIES. Nothing is stored except the trophy I chose to wear as my title (users.title)."""

from collections import Counter

from sqlalchemy.orm import Session

from app.logic import DomainError, _other_id, _won, duels_of, slots_of
from app.models import Duel, User
from app.progression import TROPHIES, TROPHY_BY_ID
from app.schemas import TrophyOut


def _longest_run(days: set[int]) -> int:
    """The most duel days in a row in a set of day indexes ({0, 1, 2, 4} -> 3)."""
    best = run = 0
    prev = None
    for day in sorted(days):
        run = run + 1 if prev is not None and day - prev == 1 else 1
        best = max(best, run)
        prev = day
    return best


def _progress(duels: list[Duel], user: User) -> dict[str, int]:
    """How far I am on each trophy (compared with its goal)."""
    live = [d for d in duels if d.status != "pending"]
    mine = [c for d in live for c in d.checkins if c.user_id == user.id]
    finished = sorted((d for d in live if d.status == "finished"), key=lambda d: (d.started_at, d.id))

    best_wins_in_a_row = run = 0
    for d in finished:
        run = run + 1 if _won(d, user) else 0
        best_wins_in_a_row = max(best_wins_in_a_row, run)

    perfect = any(sum(1 for c in d.checkins if c.user_id == user.id) >= slots_of(d) for d in live)
    rivals = {o for d in live if (o := _other_id(d, user.id))}
    finished_with = Counter(o for d in finished if (o := _other_id(d, user.id)))
    # my friends' check-ins in my duels that are confirmed (by my tap, or at day rollover)
    confirmed_by_me = sum(1 for d in live for c in d.checkins if c.user_id == _other_id(d, user.id) and c.confirmed)
    # Days in a row are duel days, as for the streak on Profile (logic._streak): the duel's own clock, not the UTC date a
    # check-in was saved on (an evening check-in in America is already the next day in UTC, and advance_duel.py moves the
    # clock, not the dates). Daily duels only: in the others, days off are part of the plan.
    streak = max(
        (_longest_run({c.day_index for c in d.checkins if c.user_id == user.id}) for d in live if d.frequency == "daily"), default=0
    )

    return {
        "first-step": len(mine),
        "first-win": sum(1 for d in finished if _won(d, user)),
        "perfect-week": 1 if perfect else 0,
        "streak-7": streak,
        "streak-30": streak,
        "hat-trick": best_wins_in_a_row,
        "social-butterfly": len(rivals),
        "ride-or-die": max(finished_with.values(), default=0),
        "explorer": len({d.hobby_id for d in live}),
        "good-sport": confirmed_by_me,
    }


def trophies_for(db: Session, user: User) -> list[TrophyOut]:
    progress = _progress(duels_of(db, user), user)
    return [
        TrophyOut(
            id=t.id,
            name=t.name,
            title=t.title,
            how=t.how.format(goal=t.goal),
            goal=t.goal,
            progress=min(progress[t.id], t.goal),
            earned=progress[t.id] >= t.goal,
        )
        for t in TROPHIES
    ]


def set_title(db: Session, user: User, trophy_id: str | None) -> None:
    """Wear an earned trophy as my title, or None to wear none."""
    if not trophy_id:
        user.title = None
        return
    if trophy_id not in TROPHY_BY_ID:
        raise DomainError("That trophy doesn't exist.", status=422)
    if not any(t.id == trophy_id and t.earned for t in trophies_for(db, user)):
        raise DomainError("Earn that trophy first.", status=400)
    user.title = trophy_id
