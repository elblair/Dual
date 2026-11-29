from typing import Literal

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app import chat, logic, shop
from app.db import get_db
from app.logic import DomainError
from app.models import Duel, User
from app.schemas import AcceptIn, CheckinDetailsIn, CheckinIn, CreateDuelIn, DuelOut, MessageIn, MessageOut, PhotoCheckinIn, PhotoOut, ProposalIn, RematchIn, SuggestIn
from app.security import current_user, optional_user

router = APIRouter(prefix="/duels", tags=["duels"])


@router.get("", response_model=list[DuelOut])
def list_duels(user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[DuelOut]:
    duels = logic.duels_of(db, user)
    db.commit()  # settling may have moved days forward
    return [logic.build_view(db, d, user) for d in duels]


# Defined before /{duel_id} so "by-code" is not read as an id.
@router.get("/by-code/{code}", response_model=DuelOut)
def duel_by_code(code: str, user: User | None = Depends(optional_user), db: Session = Depends(get_db)) -> DuelOut:
    """Works before signing in, so an invited friend can see who challenged them first."""
    return logic.build_view(db, logic.get_duel_by_code(db, code), user)


@router.post("", response_model=DuelOut)
def create_duel(body: CreateDuelIn, user: User = Depends(current_user), db: Session = Depends(get_db)) -> DuelOut:
    settings = logic.DuelSettings(body.frequency, body.times_per_week, body.verification, body.mode, body.unit, body.target)
    shop.check_stake(db, user, body.stake, settings.mode)
    duel = logic.create_duel(
        db, user, body.hobby_id, body.minutes, body.friend_id, body.goal, settings, body.custom_hobby, body.length_days, body.find_partner, body.stake
    )
    db.commit()
    return logic.build_view(db, duel, user)


@router.get("/{duel_id}", response_model=DuelOut)
def get_duel(duel_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> DuelOut:
    duel = logic.get_duel(db, duel_id, user)
    db.commit()
    return logic.build_view(db, duel, user)


@router.delete("/{duel_id}", status_code=204)
def cancel_invite(duel_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> Response:
    """Cancel a pending invite I created. Only the creator can, and only until it is accepted."""
    logic.cancel_invite(db, duel_id, user)
    db.commit()
    return Response(status_code=204)


@router.post("/{duel_id}/accept", response_model=DuelOut)
def accept(duel_id: int, body: AcceptIn | None = None, user: User = Depends(current_user), db: Session = Depends(get_db)) -> DuelOut:
    # The invited friend is not a participant yet, so look the duel up directly.
    duel = db.get(Duel, duel_id)
    if duel is None:
        raise DomainError("Duel not found.", status=404)
    stake = body.stake if body else 0
    shop.check_stake(db, user, stake, duel.mode)
    logic.accept_duel(db, duel, user, stake)
    db.commit()
    return logic.build_view(db, duel, user)


@router.post("/{duel_id}/suggest", response_model=DuelOut)
def suggest(duel_id: int, body: SuggestIn, user: User = Depends(current_user), db: Session = Depends(get_db)) -> DuelOut:
    """Suggest a different verification method for a pending duel; the other side accepts it or suggests another."""
    duel = db.get(Duel, duel_id)  # like accept: someone with the code of an open invite is not a player yet
    if duel is None:
        raise DomainError("Duel not found.", status=404)
    logic.suggest_verification(db, duel, user, body.verification)
    db.commit()
    return logic.build_view(db, duel, user)


def _action(fn):
    """Build a POST /duels/{id}/<action> handler that loads the duel for the user, runs fn, and returns the new view."""

    def handler(duel_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> DuelOut:
        duel = logic.get_duel(db, duel_id, user)
        fn(db, duel, user)
        db.commit()
        return logic.build_view(db, duel, user)

    return handler


router.add_api_route("/{duel_id}/confirm", _action(logic.confirm_friend), methods=["POST"], response_model=DuelOut)
router.add_api_route("/{duel_id}/decline", _action(logic.decline_friend), methods=["POST"], response_model=DuelOut)
router.add_api_route("/{duel_id}/rest", _action(logic.rest_day), methods=["POST"], response_model=DuelOut)
router.add_api_route("/{duel_id}/pause", _action(logic.pause_duel), methods=["POST"], response_model=DuelOut)
router.add_api_route("/{duel_id}/resume", _action(logic.resume_duel), methods=["POST"], response_model=DuelOut)
router.add_api_route("/{duel_id}/forfeit", _action(logic.forfeit_duel), methods=["POST"], response_model=DuelOut)


@router.post("/{duel_id}/checkin", response_model=DuelOut)
def checkin(duel_id: int, body: CheckinIn | None = None, user: User = Depends(current_user), db: Session = Depends(get_db)) -> DuelOut:
    """Check in (one tap). In a number duel, send the amount; logging again the same day adds to it."""
    duel = logic.get_duel(db, duel_id, user)
    logic.check_in(db, duel, user, body.amount if body else None)
    db.commit()
    return logic.build_view(db, duel, user)


@router.post("/{duel_id}/checkin/details", response_model=DuelOut)
def checkin_details(duel_id: int, body: CheckinDetailsIn, user: User = Depends(current_user), db: Session = Depends(get_db)) -> DuelOut:
    duel = logic.get_duel(db, duel_id, user)
    logic.add_check_in_details(db, duel, user, body.minutes, body.note)
    db.commit()
    return logic.build_view(db, duel, user)


@router.post("/{duel_id}/rematch", response_model=DuelOut)
def rematch(duel_id: int, body: RematchIn, user: User = Depends(current_user), db: Session = Depends(get_db)) -> DuelOut:
    old = logic.get_duel(db, duel_id, user)
    new = logic.rematch(db, old, user, body.kind)
    db.commit()
    return logic.build_view(db, new, user)


@router.post("/{duel_id}/checkin/photo", response_model=DuelOut)
def checkin_photo(duel_id: int, body: PhotoCheckinIn, user: User = Depends(current_user), db: Session = Depends(get_db)) -> DuelOut:
    """Check in with a photo (photo duels): the friend sees it and accepts or declines it."""
    duel = logic.get_duel(db, duel_id, user)
    logic.check_in_photo(db, duel, user, body.image, body.amount)
    db.commit()
    return logic.build_view(db, duel, user)


@router.get("/{duel_id}/photo/{day}", response_model=PhotoOut)
def photo(
    duel_id: int,
    day: int,
    who: Literal["me", "them"] = Query(default="them"),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
) -> PhotoOut:
    """The photo of a check-in on a day: mine or my friend's. Only the two players can see it."""
    duel = logic.get_duel(db, duel_id, user)
    return logic.photo_for(db, duel, user, day, who)


@router.get("/{duel_id}/messages", response_model=list[MessageOut])
def messages(duel_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[MessageOut]:
    duel = logic.get_duel(db, duel_id, user)
    return chat.messages_of(db, duel, user)


@router.post("/{duel_id}/messages", response_model=list[MessageOut])
def send_message(duel_id: int, body: MessageIn, user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[MessageOut]:
    duel = logic.get_duel(db, duel_id, user)
    chat.send(db, duel, user, body.text)
    db.commit()
    return chat.messages_of(db, duel, user)


@router.post("/{duel_id}/proposals", response_model=list[MessageOut])
def propose(duel_id: int, body: ProposalIn, user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[MessageOut]:
    """Suggest a change to the duel; the other player accepts or declines it in the chat."""
    duel = logic.get_duel(db, duel_id, user)
    chat.propose(db, duel, user, body.change, body.value)
    db.commit()
    return chat.messages_of(db, duel, user)


@router.post("/{duel_id}/proposals/{message_id}/{answer}", response_model=list[MessageOut])
def answer(duel_id: int, message_id: int, answer: str, user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[MessageOut]:
    if answer not in ("accept", "decline"):
        raise DomainError("Accept or decline.", status=404)
    duel = logic.get_duel(db, duel_id, user)
    chat.answer(db, duel, user, message_id, answer == "accept")
    db.commit()
    return chat.messages_of(db, duel, user)
