from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app import logic, profiles, trophies
from app.db import get_db
from app.models import User
from app.schemas import ProfileOut, StatsOut, UserHitOut
from app.security import current_user

router = APIRouter(tags=["users"])


@router.get("/users/search", response_model=list[UserHitOut])
def search_users(q: str = Query(default="", max_length=80), user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[UserHitOut]:
    """Find real accounts to challenge, by name or by the start of their email (at least 2 characters)."""
    return logic.search_users(db, user, q)


@router.get("/me/stats", response_model=StatsOut)
def my_stats(user: User = Depends(current_user), db: Session = Depends(get_db)) -> StatsOut:
    """Duels won, days checked in, the current streak, XP and tier, and trophies, computed from the database."""
    stats = logic.stats_for(db, user)
    stats.trophies = trophies.trophies_for(db, user)
    db.commit()
    return stats


@router.get("/users/{user_id}/profile", response_model=ProfileOut)
def profile(user_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)) -> ProfileOut:
    """Someone's public profile and our head to head."""
    result = profiles.profile_of(db, user, user_id)
    db.commit()
    return result
