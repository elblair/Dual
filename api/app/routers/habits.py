from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app import habits
from app.db import get_db
from app.models import User
from app.schemas import HabitCheckinIn, HabitDetailOut, HabitOut
from app.security import current_user

router = APIRouter(prefix="/habits", tags=["habits"])
Today = Query(default=None, max_length=10, description="My local date (YYYY-MM-DD)")


@router.get("", response_model=list[HabitOut])
def list_habits(today: str | None = Today, user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[HabitOut]:
    """Every community habit: mine first, then the ones that suit my interests, then the most joined."""
    return habits.habits_for(db, user, today)


@router.get("/{habit_id}", response_model=HabitDetailOut)
def get_habit(habit_id: str, today: str | None = Today, user: User = Depends(current_user), db: Session = Depends(get_db)) -> HabitDetailOut:
    return habits.habit_detail(db, user, habit_id, today)


@router.post("/{habit_id}/join", response_model=HabitDetailOut)
def join(habit_id: str, today: str | None = Today, user: User = Depends(current_user), db: Session = Depends(get_db)) -> HabitDetailOut:
    habits.join(db, user, habit_id)
    db.commit()
    return habits.habit_detail(db, user, habit_id, today)


@router.post("/{habit_id}/leave", response_model=HabitDetailOut)
def leave(habit_id: str, today: str | None = Today, user: User = Depends(current_user), db: Session = Depends(get_db)) -> HabitDetailOut:
    habits.leave(db, user, habit_id)
    db.commit()
    return habits.habit_detail(db, user, habit_id, today)


@router.post("/{habit_id}/checkin", response_model=HabitDetailOut)
def check_in(habit_id: str, body: HabitCheckinIn, user: User = Depends(current_user), db: Session = Depends(get_db)) -> HabitDetailOut:
    habits.check_in(db, user, habit_id, body.day)
    db.commit()
    return habits.habit_detail(db, user, habit_id, body.day)
