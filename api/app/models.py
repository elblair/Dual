from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Integer, LargeBinary, String, Text, UniqueConstraint, false
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(80))
    email: Mapped[str | None] = mapped_column(String(255), unique=True, nullable=True)
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    # When the person typed the code we emailed them. None = not verified yet (the app shows the Verify screen).
    email_verified_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    # Profile (Edit profile screen). All optional.
    bio: Mapped[str | None] = mapped_column(String(160), nullable=True)
    # Hobby ids from the app's catalog, comma-separated ("guitar,spanish"). Read with logic.interests_of.
    interests: Mapped[str | None] = mapped_column(String(500), nullable=True)
    # The avatar look from the avatar editor: picked parts and colors, encoded by the app (app/src/avatar/look.ts), e.g.
    # "hair=hair3,top=top2|skin=f1c8aa,hair=46301e". None = the default initial avatar. The API only checks length and characters.
    avatar: Mapped[str | None] = mapped_column(String(800), nullable=True)
    city: Mapped[str | None] = mapped_column(String(60), nullable=True)
    # Settings > "Show me on Explore": suggested to others and my live duals in the Explore feed. On by default.
    show_on_explore: Mapped[bool] = mapped_column(Boolean, default=True, server_default="1")
    # Settings > "Show me on habit leaderboards": off = I still count as a member, but others don't see my row.
    show_on_habits: Mapped[bool] = mapped_column(Boolean, default=True, server_default="1")
    # The trophy I wear as my title (progression.TROPHIES id), shown under my name. None = no title.
    title: Mapped[str | None] = mapped_column(String(32), nullable=True)
    # Set when the person deleted their account. The row stays so the duels their friends had with them keep their history;
    # everything personal is wiped (logic.delete_account) and they show as "Deleted user".
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime)


class EmailCode(Base):
    """The latest 6-digit sign-up code for a user. Only a hash is kept; a new code replaces the old one."""

    __tablename__ = "email_codes"

    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), primary_key=True)
    code_hash: Mapped[str] = mapped_column(String(64))
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    sent_at: Mapped[datetime] = mapped_column(DateTime)


class Duel(Base):
    __tablename__ = "duels"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    hobby_id: Mapped[str] = mapped_column(String(32))
    minutes: Mapped[int] = mapped_column(Integer)
    # The goal in the players' own words ("Scales for 20 minutes"). None = the app's suggestion built from the hobby and minutes.
    goal: Mapped[str | None] = mapped_column(String(80), nullable=True)
    length_days: Mapped[int] = mapped_column(Integer, default=7)
    # How often a check-in is due: daily | weekly (once a week) | perWeek (times_per_week times a week). Rules: logic.py.
    frequency: Mapped[str] = mapped_column(String(12), default="daily", server_default="daily")
    times_per_week: Mapped[int | None] = mapped_column(Integer, nullable=True)  # only for frequency perWeek
    # How check-ins are verified: mutual (the friend confirms, as before) | photo | honor. Both players agree on it.
    verification: Mapped[str] = mapped_column(String(12), default="mutual", server_default="mutual")
    # Who proposed the current verification while the duel is pending: creator | opponent. The other side accepts it (the
    # duel starts) or suggests another one, back and forth.
    verification_by: Mapped[str] = mapped_column(String(12), default="creator", server_default="creator")
    # The day index of each player's latest photo check-in the friend declined (they can retake it that day). None = none.
    creator_declined_day: Mapped[int | None] = mapped_column(Integer, nullable=True)
    opponent_declined_day: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # compete (there is a winner) | together (shared progress, no winner)
    mode: Mapped[str] = mapped_column(String(12), default="compete", server_default="compete")
    # Optional numeric goal: what is counted ("miles") and a target total for the whole duel (optional). unit None = a
    # plain yes/no check-in. In a number duel each check-in logs an amount and the higher total wins.
    unit: Mapped[str | None] = mapped_column(String(24), nullable=True)
    target: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # Custom hobby name when hobby_id is 'custom'. None for catalog hobbies.
    custom_hobby: Mapped[str | None] = mapped_column(String(80), nullable=True)
    # pending | active | paused | finished
    status: Mapped[str] = mapped_column(String(16), index=True)
    creator_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    # Set when a specific person was invited, or when someone accepted a code. None for an open invite.
    opponent_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True, index=True)
    # Coins each player bet on themselves (0 = no bet): win and get as many more, lose and lose them (shop.coins_earned).
    creator_stake: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    opponent_stake: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    # "Search for a partner": posted on Explore for anyone to accept (only while nobody is invited by name).
    find_partner: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0")
    # The code a friend enters to accept (kept after acceptance so a duel can be found by it).
    invite_code: Mapped[str | None] = mapped_column(String(8), nullable=True, unique=True)
    started_at: Mapped[datetime] = mapped_column(DateTime)
    # Current day index 0..6 (7 = finished). Caught up with the clock whenever the duel is read.
    today: Mapped[int] = mapped_column(Integer, default=0)
    paused_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    winner: Mapped[str | None] = mapped_column(String(16), nullable=True)  # creator | opponent | tie
    forfeited_by: Mapped[str | None] = mapped_column(String(16), nullable=True)  # creator | opponent
    created_at: Mapped[datetime] = mapped_column(DateTime)

    checkins: Mapped[list["Checkin"]] = relationship(cascade="all, delete-orphan", lazy="selectin")
    rest_days: Mapped[list["RestDay"]] = relationship(cascade="all, delete-orphan", lazy="selectin")


class Checkin(Base):
    __tablename__ = "checkins"
    __table_args__ = (UniqueConstraint("duel_id", "user_id", "day_index"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    duel_id: Mapped[int] = mapped_column(ForeignKey("duels.id"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    day_index: Mapped[int] = mapped_column(Integer)
    # "You confirm each other": counts for the other player's score once they confirm it.
    confirmed: Mapped[bool] = mapped_column(Boolean, default=False)
    minutes: Mapped[int] = mapped_column(Integer)
    note: Mapped[str] = mapped_column(String(200), default="")
    # Number duels: how much was logged that day (logging again the same day adds to it). None in a yes/no duel.
    amount: Mapped[float | None] = mapped_column(Float, nullable=True)
    # True when the check-in came with a photo (photo verification); the image itself is in CheckinPhoto.
    has_photo: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    created_at: Mapped[datetime] = mapped_column(DateTime)

    photo: Mapped["CheckinPhoto | None"] = relationship(cascade="all, delete-orphan", uselist=False, lazy="select")


class CheckinPhoto(Base):
    """The photo of a photo check-in, kept in the database (no file storage on Render). The app shrinks it first."""

    __tablename__ = "checkin_photos"

    checkin_id: Mapped[int] = mapped_column(ForeignKey("checkins.id"), primary_key=True)
    content_type: Mapped[str] = mapped_column(String(32))
    data: Mapped[bytes] = mapped_column(LargeBinary)
    created_at: Mapped[datetime] = mapped_column(DateTime)


class RestDay(Base):
    __tablename__ = "rest_days"
    __table_args__ = (UniqueConstraint("duel_id", "user_id", "day_index"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    duel_id: Mapped[int] = mapped_column(ForeignKey("duels.id"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    day_index: Mapped[int] = mapped_column(Integer)


class Purchase(Base):
    """An avatar piece someone bought in the shop (progression.SHOP), with what it cost then. Coins are not stored: they are
    computed from real activity minus the sum of these prices (shop.coins_for)."""

    __tablename__ = "purchases"
    __table_args__ = (UniqueConstraint("user_id", "item_id"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    item_id: Mapped[str] = mapped_column(String(32))
    price: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime)


class HabitMember(Base):
    """Someone in a community habit (app/habits.py HABITS): they show on its leaderboard."""

    __tablename__ = "habit_members"
    __table_args__ = (UniqueConstraint("habit_id", "user_id"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    habit_id: Mapped[str] = mapped_column(String(32), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    joined_at: Mapped[datetime] = mapped_column(DateTime)


class HabitCheckin(Base):
    """One day done on a community habit, on the person's own calendar day."""

    __tablename__ = "habit_checkins"
    __table_args__ = (UniqueConstraint("habit_id", "user_id", "day"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    habit_id: Mapped[str] = mapped_column(String(32), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    day: Mapped[date] = mapped_column(Date)
    created_at: Mapped[datetime] = mapped_column(DateTime)


class DuelMessage(Base):
    """A chat message between the two players of a duel. kind "proposal" asks to change the duel (change + value); the
    other player accepts or declines it (status)."""

    __tablename__ = "duel_messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    duel_id: Mapped[int] = mapped_column(ForeignKey("duels.id"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    text: Mapped[str] = mapped_column(String(500), default="")
    kind: Mapped[str] = mapped_column(String(16), default="text")  # text | proposal
    change: Mapped[str | None] = mapped_column(String(16), nullable=True)  # pause | minutes | length
    value: Mapped[int | None] = mapped_column(Integer, nullable=True)
    status: Mapped[str | None] = mapped_column(String(16), nullable=True)  # open | accepted | declined
    created_at: Mapped[datetime] = mapped_column(DateTime)
