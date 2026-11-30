"""Request/response shapes. JSON uses camelCase and mirrors app/src/data/types.ts."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


Frequency = Literal["daily", "weekly", "perWeek"]
Verification = Literal["mutual", "photo", "honor"]
DuelMode = Literal["compete", "together"]


class MeOut(CamelModel):
    id: str
    name: str
    email: str | None = None
    # False until the person types the code we emailed at sign-up.
    email_verified: bool = False
    # Profile: all optional (a new account has none of them).
    bio: str | None = None
    # Hobby ids from the app's catalog.
    interests: list[str] = []
    # The avatar look from the avatar editor (app/src/avatar/look.ts), or None for the default initial.
    avatar: str | None = None
    city: str | None = None
    # Settings > "Show me on Explore" (people suggestions and the live duals feed).
    show_on_explore: bool = True
    # Settings > "Show me on habit leaderboards".
    show_on_habits: bool = True
    # The trophy I wear as my title (its id) and the title text shown under my name. None = no title.
    title_id: str | None = None
    title: str | None = None


class AuthOut(CamelModel):
    token: str
    me: MeOut


class PersonOut(CamelModel):
    id: str
    name: str
    tone: Literal["you", "opponent", "neutral"]
    # True when this person deleted their account (shown as "Deleted user"; they can't be challenged again).
    deleted: bool = False
    # Their avatar look (None = the initial). Cleared when they delete their account.
    avatar: str | None = None
    # The title they wear (from a trophy), or None.
    title: str | None = None


class PendingOut(CamelModel):
    minutes: int
    note: str
    # Number duels: the amount waiting to be confirmed (that day's total so far).
    amount: float | None = None
    day_index: int
    # A photo check-in: the friend looks at it (GET /duels/{id}/photo/{day}?who=them) before accepting or declining.
    photo: bool = False


class ResultOut(CamelModel):
    # None in a Together duel (nobody wins).
    winner: Literal["me", "them", "tie"] | None
    forfeited_by: Literal["me", "them"] | None = None
    # Together duels: who completed the goal (every check-in done, or the shared total reached the target). None in a
    # Compete duel, and in a Together number duel without a target (there is nothing to complete, only a shared total).
    completed: Literal["both", "me", "them", "neither"] | None = None


class ActivityOut(CamelModel):
    """One check-in in the "Recent check-ins" feed on the Duel screen."""

    who: Literal["me", "them"]
    minutes: int
    note: str
    created_at: str
    # Whether it has been confirmed ("you confirm each other"; day rollover confirms everything too).
    confirmed: bool
    day_index: int
    photo: bool = False
    amount: float | None = None


class DuelOut(CamelModel):
    id: str
    hobby_id: str
    minutes: int
    # The goal text the players wrote, or None when the app's suggestion applies.
    goal: str | None
    length_days: int
    slots: int  # check-ins each player can make (the dots): 7 daily, 1 weekly, N perWeek
    # Duel settings the creator chose (old duels: daily, mutual, compete, no number).
    frequency: Frequency
    # Only when frequency is perWeek.
    times_per_week: int | None
    verification: Verification
    # While pending: who proposed the current method. "them" = I can accept it or suggest another; "me" = waiting for them.
    verification_proposed_by: Literal["me", "them"]
    # My photo check-in for today was declined by the friend (I can retake it).
    declined_today: bool
    mode: DuelMode
    # What is counted ("miles") and an optional target total for the whole duel; unit None for a plain yes/no check-in.
    unit: str | None
    target: int | None
    # Number duels: my total (all I logged) and the friend's (confirmed only, like their_days). None in a yes/no duel.
    my_total: float | None = None
    their_total: float | None = None
    # Custom hobby name when hobby_id is 'custom'. None for catalog hobbies.
    custom_hobby: str | None
    status: Literal["pending", "active", "paused", "finished"]
    # None for an open invite nobody has accepted yet.
    opponent: PersonOut | None
    creator: PersonOut
    viewer_is_creator: bool
    # Only while the duel is pending.
    invite_code: str | None
    # Posted on Explore for anyone to accept ("Search for a partner").
    find_partner: bool = False
    # Coins each side bet on themselves (0 = no bet).
    my_stake: int = 0
    their_stake: int = 0
    # When the duel started (None while pending).
    started_at: str | None
    today: int
    my_days: list[int]
    their_days: list[int]
    my_rest_days: list[int]
    rest_left: int
    their_pending: PendingOut | None
    # The latest check-ins of both players, newest first (empty for someone who is not a player).
    activity: list[ActivityOut]
    paused_until: str | None
    result: ResultOut | None


class RegisterIn(CamelModel):
    name: str = Field(min_length=1, max_length=80)
    email: str = Field(min_length=3, max_length=255, pattern=r"^[^@\s]+@[^@\s]+$")
    password: str = Field(min_length=6, max_length=128)


class ProfileIn(CamelModel):
    """Edit profile. Only the fields that are sent change; null (or an empty text) clears one."""

    bio: str | None = Field(default=None, max_length=1000)
    interests: list[str] | None = Field(default=None, max_length=50)
    avatar: str | None = Field(default=None, max_length=800)  # logic.AVATAR_MAX
    city: str | None = Field(default=None, max_length=1000)
    show_on_explore: bool | None = None
    show_on_habits: bool | None = None
    # Wear an earned trophy as my title (its id), or null for none.
    title_id: str | None = Field(default=None, max_length=32)


class VerifyEmailIn(CamelModel):
    code: str = Field(min_length=6, max_length=6, pattern=r"^\d{6}$")


class LoginIn(CamelModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1, max_length=128)


class CreateDuelIn(CamelModel):
    hobby_id: str = Field(min_length=1, max_length=32)
    minutes: int
    # Own words for the goal (up to 60 characters once trimmed). Omit or null for the suggestion built from hobby and minutes.
    goal: str | None = Field(default=None, max_length=300)
    # Duel settings. All optional: omitted means daily, mutual confirm, compete, no number (how duels worked before).
    frequency: Frequency = "daily"
    times_per_week: int | None = None
    verification: Verification = "mutual"
    mode: DuelMode = "compete"
    unit: str | None = Field(default=None, max_length=100)
    target: int | None = None
    # Custom hobby name when hobby_id is 'custom'.
    custom_hobby: str | None = Field(default=None, max_length=80)
    # A person found with /users/search. None = an open invite that a friend accepts with the code.
    friend_id: str | None = Field(default=None, max_length=32)
    # How many days the duel runs (1–365). Defaults to 7.
    length_days: int = Field(default=7, ge=1, le=365)
    # "Search for a partner": post it on Explore for anyone to accept (no friend_id).
    find_partner: bool = False
    # Coins I bet on myself (progression.STAKES; compete duels only).
    stake: int = 0


class SuggestIn(CamelModel):
    """Suggest a different verification method for a pending duel (the other side then accepts it or suggests another)."""

    verification: Verification


class PhotoCheckinIn(CamelModel):
    """A photo check-in: the image as base64 (JPEG, PNG or WebP; the app shrinks it to about 1000 px first)."""

    image: str = Field(min_length=1, max_length=4_000_000)
    # Number duels: how much (required there, not allowed in a yes/no duel).
    amount: float | None = None


class CheckinIn(CamelModel):
    """A check-in. Number duels send how much (required there); a yes/no duel sends nothing."""

    amount: float | None = None


class PhotoOut(CamelModel):
    content_type: str
    # The image as base64 (the app shows it as a data: URI).
    data: str


class CheckinDetailsIn(CamelModel):
    """Optional details for today's check-in (the one-tap check-in logs the duel's goal minutes and no note)."""

    minutes: int = Field(ge=1, le=240)
    note: str = Field(default="", max_length=200)


class RematchIn(CamelModel):
    kind: Literal["same", "easier"]


class UserHitOut(CamelModel):
    id: str
    name: str
    email_hint: str
    # Friendship level from finished duels together (None until you have finished one).
    level: str | None
    avatar: str | None = None


class ExplorePersonOut(CamelModel):
    id: str
    name: str
    avatar: str | None
    email_hint: str
    # Interests we share (catalog ids, in my order).
    shared_interests: list[str]
    # How many people we have both dualed with, and the first one's name ("Dualed with Sam").
    mutual_count: int
    mutual_name: str | None = None
    # Joined recently with nothing in common yet ("New on Dual").
    is_new: bool = False


class TrendingHobbyOut(CamelModel):
    hobby_id: str
    # Duals going on right now (active or paused) for this hobby, across everyone.
    active_duals: int
    players: int


class FeedPlayerOut(CamelModel):
    id: str
    name: str
    avatar: str | None
    # Confirmed check-ins so far.
    done: int


class FeedDuelOut(CamelModel):
    """A live dual between two people who both show on Explore. Only public facts: names, hobby, goal, progress."""

    id: str
    hobby_id: str
    # The name of a custom hobby (hobby_id "custom"), else None.
    custom_hobby: str | None = None
    minutes: int
    goal: str | None
    mode: DuelMode
    # How often (shown in the suggested goal when nobody wrote one).
    frequency: Frequency = "daily"
    times_per_week: int | None = None
    slots: int
    # 1-based day of the duel, and its length.
    day: int
    length_days: int
    players: list[FeedPlayerOut]


class OpenDuelOut(CamelModel):
    """A duel someone posted with "Search for a partner": anyone can accept it."""

    id: str
    hobby_id: str
    custom_hobby: str | None
    minutes: int
    goal: str | None
    length_days: int
    frequency: Frequency
    times_per_week: int | None
    mode: DuelMode
    unit: str | None
    target: int | None
    creator: PersonOut
    # When it was posted (ISO)
    posted_at: str
    # To open it on the Accept screen (its rules and bet)
    invite_code: str = ""
    verification: str = "mutual"
    stake: int = 0


class ExploreOut(CamelModel):
    people: list[ExplorePersonOut]
    trending: list[TrendingHobbyOut]
    feed: list[FeedDuelOut]
    # Duels looking for a partner (not mine), newest first
    open_duels: list[OpenDuelOut] = []


class TierOut(CamelModel):
    name: str
    min_xp: int
    perk: str | None
    reached: bool


class StatsOut(CamelModel):
    duels_won: int
    days_checked_in: int
    current_streak: int
    # My own check-in times (ISO, UTC) from the last 14 days: the app draws this week's streak bubbles from them.
    recent_check_ins: list[str]
    # Progression, all computed from check-ins and duels (rules: app/progression.py).
    xp: int
    tier: str
    next_tier: str | None
    xp_to_next: int | None
    # 0 to 1 towards the next tier (1 at the top tier).
    progress: float
    rest_days_per_duel: int
    tiers: list["TierOut"]
    # Every trophy, earned or not, with my progress (rules: app/progression.py TROPHIES).
    trophies: list["TrophyOut"] = []


class TrophyOut(CamelModel):
    id: str
    name: str
    # The title someone wearing it shows ("Perfectionist").
    title: str
    # How to earn it ("Win 3 duels in a row").
    how: str
    goal: int
    # Up to goal.
    progress: int
    earned: bool


class RivalOut(CamelModel):
    person: PersonOut
    duels: int
    wins: int
    losses: int
    ties: int
    active: int
    finished: int
    level: str | None
    next_level: str | None
    duels_to_next_level: int | None


class LeaderRowOut(CamelModel):
    id: str
    name: str
    tone: Literal["you", "opponent", "neutral"]
    wins: int
    is_you: bool
    avatar: str | None = None
    title: str | None = None


class GroupsOut(CamelModel):
    rivals: list[RivalOut]
    leaderboard: list[LeaderRowOut]


class ShopItemOut(CamelModel):
    # An avatar piece id (app/src/avatar/parts.ts)
    id: str
    price: int
    # The rank that unlocks buying it
    tier: str
    owned: bool
    # My rank is high enough to buy it
    unlocked: bool


class ShopOut(CamelModel):
    # Coins I can spend: earned from real activity minus what I spent
    coins: int
    # My rank now
    tier: str
    items: list[ShopItemOut]
    # How coins are earned (progression.py), for the "+10 coins" moments in the app
    rates: "CoinRatesOut"


class CoinRatesOut(CamelModel):
    check_in: int
    finished_duel: int
    duel_won: int
    trophy: int
    habit_check_in: int
    # The amounts you can bet on yourself
    stakes: list[int]


class HabitOut(CamelModel):
    id: str
    title: str
    # Catalog hobby ids it suits
    hobby_ids: list[str]
    # How many people are in it
    members: int
    joined: bool
    checked_in_today: bool
    my_streak: int
    # It suits one of my interests
    matches_interests: bool
    # A few of the people in it (who show on habit leaderboards), for the faces on its card
    faces: list[PersonOut] = []


class AcceptIn(CamelModel):
    # Coins I bet on myself when accepting (progression.STAKES; compete duels only).
    stake: int = 0


class HabitRowOut(CamelModel):
    person: PersonOut
    # Days in a row up to today
    streak: int
    # Days done in the last 7 days
    week: int
    # Days done in all
    total: int
    checked_in_today: bool
    is_you: bool


class HabitDetailOut(HabitOut):
    # Everyone in the habit, best week first
    leaderboard: list[HabitRowOut]


class HabitCheckinIn(CamelModel):
    # My local date (YYYY-MM-DD)
    day: str | None = Field(default=None, max_length=10)


class MessageIn(CamelModel):
    text: str = Field(min_length=1, max_length=500)


class ProposalIn(CamelModel):
    # pause: stop the clock (value unused) · minutes: a new daily goal · length: a new number of days
    change: Literal["pause", "minutes", "length"]
    value: int = Field(default=0, ge=0, le=365)


class MessageOut(CamelModel):
    id: str
    # Who wrote it, from my side
    mine: bool
    name: str
    text: str
    kind: Literal["text", "proposal"]
    change: str | None = None
    value: int | None = None
    # open | accepted | declined
    status: str | None = None
    # When (ISO)
    at: str


class ProfileOut(CamelModel):
    """Someone's public profile (from a duel or Groups): who they are and how we've done against each other."""

    person: PersonOut
    bio: str | None
    city: str | None
    interests: list[str]
    tier: str
    duels_won: int
    days_checked_in: int
    trophies_earned: int
    # Head to head, finished duels between us
    my_wins: int
    their_wins: int
    ties: int
    # Our friendship level, if any
    level: str | None
