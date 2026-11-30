from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app import shop
from app.db import get_db
from app.models import User
from app.schemas import ShopOut
from app.security import current_user

router = APIRouter(prefix="/shop", tags=["shop"])


@router.get("", response_model=ShopOut)
def my_shop(user: User = Depends(current_user), db: Session = Depends(get_db)) -> ShopOut:
    """My coins, my rank and every avatar piece for sale: its price, the rank that unlocks it, and whether I own it."""
    result = shop.shop_for(db, user)
    db.commit()  # settling duels may have moved them on
    return result


@router.post("/{item_id}/buy", response_model=ShopOut)
def buy(item_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)) -> ShopOut:
    """Buy a piece with coins (needs its rank and enough coins). Returns the shop after the purchase."""
    result = shop.buy(db, user, item_id)
    db.commit()
    return result
