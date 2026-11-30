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


# ---- coins and the avatar shop. Coins are computed on read like XP: earned from real activity minus what was spent
# (the purchases table). Only purchases are stored.
COINS_PER_CHECKIN = 10  # each of my own duel check-ins
COINS_PER_FINISHED_DUEL = 25  # each duel that ended (win, loss or tie)
COINS_PER_DUEL_WON = 50  # on top, for a win
COINS_PER_TROPHY = 100  # each trophy earned
COINS_PER_HABIT_CHECKIN = 5  # each check-in on a community habit (Explore)


# Bet on yourself (coins only, never money): the amounts you can stake on a compete duel. Win: you get as many more.
# Lose: you lose them. Tie: you keep them. While the duel runs they are held (not spendable).
STAKES = (0, 10, 25, 50)


@dataclass(frozen=True)
class ShopItem:
    # An avatar piece id from the app (app/src/avatar/parts.ts: "hat3", "top14", ...)
    id: str
    price: int
    # The tier (rank) that unlocks buying it: a TIERS name
    tier: str


# What is for sale. Anything NOT listed is free for everyone: every skin tone, hairstyle, bangs, facial hair, the face
# pieces, glasses, freckles, the headscarf (hat7), and the starter clothes (tops 1, 3, 6, 9; bottoms 1, 2, 11, 12; shoes
# 1-4). Who you are is never sold or locked; outfits and extras are, and open up as you rank up. Colors are all free.
def _items(tier: str, price: int, *ids: str) -> list[ShopItem]:
    return [ShopItem(i, price, tier) for i in ids]


SHOP: tuple[ShopItem, ...] = tuple(
    _items("Bronze", 60, "top4", "top5", "top11", "top12", "top15", "top16")
    + _items("Bronze", 80, "top2", "top10", "bottom4", "bottom5", "bottom6", "bottom8", "bottom13", "shoes5", "shoes6")
    + _items("Bronze", 50, "earrings1", "earrings2", "earrings3", "earrings4", "earrings5")
    + _items("Silver", 150, "outer1", "outer2", "outer5", "top7", "top8", "bottom3", "bottom7", "bottom9", "bottom10", "bottom14", "bottom15")
    + _items("Silver", 120, "hat1", "hat2", "hat4", "hat6", "piercings1", "piercings2", "piercings3", "piercings4")
    + _items("Gold", 250, "dress1", "dress2", "dress4", "dress6", "top13", "top14", "bottom16")
    + _items("Gold", 200, "held1", "held2", "scarf1")
    + _items("Platinum", 400, "outer3", "outer4", "hat3", "hat5", "held3", "held4")
    + _items("Diamond", 600, "dress3", "dress5")
)
SHOP_BY_ID = {i.id: i for i in SHOP}
