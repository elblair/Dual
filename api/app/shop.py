"""The avatar shop: coins from real activity (rates in progression.py), items for sale and the rank that unlocks each
(progression.SHOP). Free pieces are everything not in SHOP. Only purchases are stored (the purchases table)."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app import progression as cfg
from app.logic import DomainError, _won, duels_of, utcnow, xp_from
from app.models import Purchase, User
from app.schemas import ShopItemOut, ShopOut
from app.trophies import trophies_for

TIER_ORDER = [t.name for t in cfg.TIERS]


def coins_earned(db: Session, user: User) -> int:
    """Everything I have earned: my check-ins, finished duels, wins, trophies and community-habit check-ins."""
    duels = duels_of(db, user)
    coins = 0
    for d in duels:
        if d.status == "pending":
            continue
        coins += cfg.COINS_PER_CHECKIN * sum(1 for c in d.checkins if c.user_id == user.id)
        if d.status == "finished":
            coins += cfg.COINS_PER_FINISHED_DUEL
            if _won(d, user):
                coins += cfg.COINS_PER_DUEL_WON
    coins += cfg.COINS_PER_TROPHY * sum(1 for t in trophies_for(db, user) if t.earned)
    coins += cfg.COINS_PER_HABIT_CHECKIN * habit_checkins_of(db, user)
    return coins


def habit_checkins_of(db: Session, user: User) -> int:
    """Check-ins on community habits, when that feature is there (it adds a habit_checkins table)."""
    from app import models

    model = getattr(models, "HabitCheckin", None)
    if model is None:
        return 0
    return len(db.scalars(select(model.id).where(model.user_id == user.id)).all())


def owned_of(db: Session, user: User) -> dict[str, int]:
    """Item id -> price paid."""
    return {p.item_id: p.price for p in db.scalars(select(Purchase).where(Purchase.user_id == user.id)).all()}


def coins_for(db: Session, user: User) -> int:
    return coins_earned(db, user) - sum(owned_of(db, user).values())


def _tier_index(name: str) -> int:
    return TIER_ORDER.index(name)


def shop_for(db: Session, user: User) -> ShopOut:
    tier = cfg.tier_for(xp_from(duels_of(db, user), user)).name
    owned = owned_of(db, user)
    return ShopOut(
        coins=coins_earned(db, user) - sum(owned.values()),
        tier=tier,
        items=[
            ShopItemOut(id=i.id, price=i.price, tier=i.tier, owned=i.id in owned, unlocked=_tier_index(i.tier) <= _tier_index(tier))
            for i in cfg.SHOP
        ],
    )


def buy(db: Session, user: User, item_id: str) -> ShopOut:
    item = cfg.SHOP_BY_ID.get(item_id)
    if item is None:
        raise DomainError("That isn't in the shop.", status=404)
    shop = shop_for(db, user)
    if any(i.id == item_id and i.owned for i in shop.items):
        raise DomainError("You already have this.", status=409)
    if _tier_index(item.tier) > _tier_index(shop.tier):
        raise DomainError(f"Reach {item.tier} to unlock this.", status=403)
    if shop.coins < item.price:
        raise DomainError(f"You need {item.price - shop.coins} more coins.", status=400)
    db.add(Purchase(user_id=user.id, item_id=item.id, price=item.price, created_at=utcnow()))
    db.flush()
    return shop_for(db, user)
