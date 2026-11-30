"""Someone's public profile, seen from a duel, a habit or Groups: who they are, their rank and record, and our head to head."""

from app import progression as cfg
from app.logic import DomainError, _won, duels_of, interests_of, person_for, stats_for, xp_from
from app.models import User
from app.schemas import ProfileOut
from app.trophies import trophies_for
from sqlalchemy.orm import Session


def profile_of(db: Session, viewer: User, user_id: str) -> ProfileOut:
    person = db.get(User, user_id)
    if person is None or person.deleted_at is not None:
        raise DomainError("That person isn't on Dual anymore.", status=404)
    stats = stats_for(db, person)
    mine = wins = theirs = ties = 0
    together = 0
    dueled = False  # any duel between us that was accepted
    for d in duels_of(db, viewer):
        if {d.creator_id, d.opponent_id} != {viewer.id, person.id}:
            continue
        dueled = dueled or d.status != "pending"
        if d.status != "finished":
            continue
        together += 1
        if d.mode == "together":
            continue  # no winner and no tie: Together duels count for the friendship level only (as in Groups)
        if not d.winner or d.winner == "tie":
            ties += 1
        elif _won(d, viewer):
            mine += 1
        else:
            theirs += 1
    return ProfileOut(
        person=person_for(person, viewer.id),
        bio=person.bio,
        # Strangers can open a profile (Explore, habits, partner search): the city only shows to people I have dueled with.
        city=person.city if dueled or person.id == viewer.id else None,
        interests=interests_of(person),
        tier=cfg.tier_for(xp_from(duels_of(db, person), person)).name,
        duels_won=stats.duels_won,
        days_checked_in=stats.days_checked_in,
        trophies_earned=sum(1 for t in trophies_for(db, person) if t.earned),
        my_wins=mine,
        their_wins=theirs,
        ties=ties,
        level=cfg.level_for(together) if person.id != viewer.id else None,
    )
