"""Chat inside a duel, and proposals to change it ("pause for now", "make it 20 minutes", "make it 14 days") that the
other player accepts or declines. Only the two players see a duel's messages."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.logic import MAX_LENGTH_DAYS, DomainError, _iso, pause_duel, utcnow
from app.models import Duel, DuelMessage, User
from app.schemas import MessageOut

LIMIT = 200
MINUTES = range(1, 241)


def _players(duel: Duel, user: User) -> None:
    if user.id not in (duel.creator_id, duel.opponent_id):
        raise DomainError("Duel not found.", status=404)


def _out(m: DuelMessage, user: User, names: dict[str, str]) -> MessageOut:
    return MessageOut(
        id=str(m.id), mine=m.user_id == user.id, name=names.get(m.user_id, ""), text=m.text, kind=m.kind,
        change=m.change, value=m.value, status=m.status, at=_iso(m.created_at) or "",
    )


def messages_of(db: Session, duel: Duel, user: User) -> list[MessageOut]:
    _players(duel, user)
    rows = db.scalars(select(DuelMessage).where(DuelMessage.duel_id == duel.id).order_by(DuelMessage.created_at, DuelMessage.id)).all()[-LIMIT:]
    names = {u.id: u.name for u in (db.get(User, duel.creator_id), db.get(User, duel.opponent_id) if duel.opponent_id else None) if u}
    return [_out(m, user, names) for m in rows]


def send(db: Session, duel: Duel, user: User, text: str) -> None:
    _players(duel, user)
    text = " ".join(text.split())
    if not text:
        raise DomainError("Write something first.", status=422)
    db.add(DuelMessage(duel_id=duel.id, user_id=user.id, text=text[:500], kind="text", created_at=utcnow()))


def _describe(change: str, value: int) -> str:
    if change == "pause":
        return "Pause the duel for now"
    if change == "minutes":
        return f"Make the daily goal {value} min"
    return f"Make the duel {value} days long"


def propose(db: Session, duel: Duel, user: User, change: str, value: int) -> None:
    _players(duel, user)
    if duel.status not in ("active", "paused") or not duel.opponent_id:
        raise DomainError("You can suggest changes once the duel has started.")
    if change == "pause" and duel.status != "active":
        raise DomainError("This duel is already paused.")
    if change == "minutes" and duel.unit:
        raise DomainError("This duel tracks a number, not minutes.", status=422)
    if change == "minutes" and value not in MINUTES:
        raise DomainError("Pick between 1 and 240 minutes.", status=422)
    if change == "length" and value == duel.length_days:
        raise DomainError(f"The duel is already {value} days.", status=422)
    if change == "length" and not duel.today < value <= MAX_LENGTH_DAYS:
        raise DomainError("Pick a length that's longer than the days already played.", status=422)
    open_ones = db.scalars(select(DuelMessage).where(DuelMessage.duel_id == duel.id, DuelMessage.status == "open")).all()
    for m in open_ones:  # one open proposal at a time: a new one replaces the old
        m.status = "declined"
    db.add(DuelMessage(duel_id=duel.id, user_id=user.id, text=_describe(change, value), kind="proposal", change=change, value=value, status="open", created_at=utcnow()))


def answer(db: Session, duel: Duel, user: User, message_id: int, accept: bool) -> None:
    _players(duel, user)
    m = db.get(DuelMessage, message_id)
    if m is None or m.duel_id != duel.id or m.kind != "proposal":
        raise DomainError("That suggestion doesn't exist.", status=404)
    if m.status != "open":
        raise DomainError("That suggestion was already answered.")
    if m.user_id == user.id:
        raise DomainError("Your partner answers your suggestion.")
    if accept:
        if m.change == "pause":
            pause_duel(db, duel, user)
        elif m.change == "minutes":
            duel.minutes = m.value
            duel.goal = None  # the written goal named the old minutes
        elif m.change == "length":
            if m.value <= duel.today:
                raise DomainError("The duel is already past that many days.")
            duel.length_days = m.value
    m.status = "accepted" if accept else "declined"


def forget(db: Session, user: User) -> None:
    """Deleting my account: my messages go."""
    for m in db.scalars(select(DuelMessage).where(DuelMessage.user_id == user.id)).all():
        db.delete(m)
