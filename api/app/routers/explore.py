from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app import explore
from app.db import get_db
from app.models import User
from app.schemas import ExploreOut
from app.security import current_user

router = APIRouter(tags=["explore"])


@router.get("/explore", response_model=ExploreOut)
def explore_page(user: User = Depends(current_user), db: Session = Depends(get_db)) -> ExploreOut:
    """People you may know (shared interests, people dualed in common, or new on Dual), the hobbies with the most duals
    going now, and a feed of live duals between people who show on Explore."""
    result = explore.explore_for(db, user)
    db.commit()  # settling a duel's clock may have moved it on
    return result
