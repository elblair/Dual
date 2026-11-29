"""Progression rules: XP, tiers, friendship levels. Every number lives in this file.

Nothing here is stored: XP, the tier and the friendship levels are computed from check-ins and duels each time they are
read (see `logic.xp_for`, `logic.stats_for`, `logic.groups_for`), so there are no extra tables.
"""

from dataclasses import dataclass

# ---- XP
XP_PER_CHECKIN = 10  # each of my own check-ins
XP_PER_CONFIRMED_FRIEND_CHECKIN = 25  # each check-in of my friend that has been confirmed in my duels
XP_PER_DUEL_WON = 50  # each finished duel I won (a forfeit win counts), or Together duel I completed


# ---- tiers
@dataclass(frozen=True)
class Tier:
    name: str
    min_xp: int
    rest_days_per_duel: int
    # What reaching this tier unlocks, shown on You. None = nothing to unlock.
    perk: str | None


# A full 7-day daily duel with a friend who checks in every day is worth about 300 XP (7 x 10 + 7 x 25 + a win's 50), so
# the tiers need roughly 2, 4, 8 and 16 such duels (SCRUM-28; before this, one duel was enough for Silver).
TIERS: tuple[Tier, ...] = (
    Tier("Bronze", 0, 2, None),
    Tier("Silver", 500, 3, "3 rest days per duel instead of 2"),
    Tier("Gold", 1200, 3, "Start group rivalries (coming later)"),
    Tier("Platinum", 2500, 3, None),
    Tier("Diamond", 5000, 3, None),
)


def tier_for(xp: int) -> Tier:
    """The highest tier whose threshold the XP reaches."""
    reached = [t for t in TIERS if xp >= t.min_xp]
    return reached[-1]


def next_tier_for(xp: int) -> Tier | None:
    """The next tier to reach, or None at the top."""
    return next((t for t in TIERS if t.min_xp > xp), None)


def rest_days_for(xp: int) -> int:
    return tier_for(xp).rest_days_per_duel


# ---- friendship levels, from FINISHED duels with the same friend (highest threshold first)
FRIENDSHIP_LEVELS: tuple[tuple[int, str], ...] = (
    (6, "Ride or die"),
    (3, "Regulars"),
    (1, "New rivals"),
)


def level_for(finished_duels_together: int) -> str | None:
    """None until the two of you have finished a duel together."""
    for minimum, name in FRIENDSHIP_LEVELS:
        if finished_duels_together >= minimum:
            return name
    return None


def next_level_for(finished_duels_together: int) -> tuple[str, int] | None:
    """The next friendship level and how many more finished duels it needs, or None at the top."""
    for minimum, name in reversed(FRIENDSHIP_LEVELS):
        if finished_duels_together < minimum:
            return name, minimum - finished_duels_together
    return None


# ---- trophies (SCRUM-26): earned from real duels and check-ins, computed on read. Each one can be worn as a title.
@dataclass(frozen=True)
class TrophyRule:
    id: str
    name: str
    # Shown under someone's name when they wear this trophy as their title.
    title: str
    # How to earn it, in the app's words; {goal} is replaced by the number.
    how: str
    goal: int


TROPHIES: tuple[TrophyRule, ...] = (
    TrophyRule("first-step", "First Step", "Rookie", "Check in for the first time", 1),
    TrophyRule("first-win", "First Win", "Winner", "Win a duel", 1),
    TrophyRule("perfect-week", "Perfect Week", "Perfectionist", "Fill every dot of a duel", 1),
    TrophyRule("streak-7", "7-Day Streak", "On Fire", "Check in {goal} days in a row", 7),
    TrophyRule("streak-30", "30-Day Streak", "Unstoppable", "Check in {goal} days in a row", 30),
    TrophyRule("hat-trick", "Hat Trick", "Hat Trick Hero", "Win {goal} duels in a row", 3),
    TrophyRule("social-butterfly", "Social Butterfly", "Social Butterfly", "Duel {goal} different people", 5),
    TrophyRule("ride-or-die", "Ride or Die", "Ride or Die", "Finish {goal} duels with the same friend", 6),
    TrophyRule("explorer", "Explorer", "Explorer", "Duel in {goal} different hobbies", 3),
    TrophyRule("good-sport", "Good Sport", "Good Sport", "Confirm {goal} of your friends' check-ins", 20),
)
TROPHY_BY_ID = {t.id: t for t in TROPHIES}
