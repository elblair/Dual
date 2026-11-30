import { buildDays, buildSlots, type DayState } from '@/components';
import type { ColorName } from '@/theme';
import type { Duel } from '@/data';
import type { DuelMode } from '@/data/types';
import { defaultGoal, easierGoalText, easierMinutes, hobbyById, VERIFICATIONS } from '@/data/catalog';

/** A number duel: each check-in logs an amount of `unit` and the higher total wins. */
export const isNumberDuel = (d: Duel) => d.unit != null;

/** 3, 3.5, 1,250 (at most 2 decimals). */
export const formatAmount = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
/** "3.5 miles". */
export const amountText = (n: number, unit: string) => `${formatAmount(n)} ${unit}`;

/** Together (SCRUM-42): no winner, both aim to finish it; in a number duel the totals add up to one shared total. */
export const isTogether = (d: Duel) => d.mode === 'together';
/** Both players' totals added up (Together number duels). */
export const teamTotal = (d: Duel) => Math.round(((d.myTotal ?? 0) + (d.theirTotal ?? 0)) * 100) / 100;

/** The score: check-ins in a yes/no duel, the total in a number duel. */
export const myScore = (d: Duel) => (isNumberDuel(d) ? d.myTotal ?? 0 : d.myDays.length);
export const theirScore = (d: Duel) => (isNumberDuel(d) ? d.theirTotal ?? 0 : d.theirDays.length);

/** "4 – 4" (en dash, as in the design); totals in a number duel ("12.5 – 9"). Together shows the team's progress instead:
 *  the shared total ("39.5"), or check-ins done out of all of both players' check-ins ("5 / 14"). */
export function scoreText(d: Duel): string {
  if (isTogether(d)) {
    return isNumberDuel(d) ? formatAmount(teamTotal(d)) : `${d.myDays.length + d.theirDays.length} / ${2 * d.slots}`;
  }
  return `${formatAmount(myScore(d))} – ${formatAmount(theirScore(d))}`;
}

/** A total for display: "64 / 100 miles" with a target, "64 miles" without. */
export function totalText(d: Duel, total: number): string {
  const unit = d.unit ?? '';
  return d.target ? `${formatAmount(total)} / ${amountText(d.target, unit)}` : amountText(total, unit);
}

/** How full a player's bar is: the total against the target, or against the higher of the two totals without one. */
export function totalProgress(d: Duel, total: number): number {
  const scale = d.target ?? Math.max(myScore(d), theirScore(d));
  return scale > 0 ? Math.min(1, total / scale) : 0;
}

/** A number duel without a photo can log again the same day (it adds up): after today's check-in, "Log more". */
export const canLogMore = (d: Duel) =>
  isNumberDuel(d) && d.verification !== 'photo' && isLive(d) && checkedInToday(d) && !restingToday(d);

/** How a number duel is won, for Accept, Sent and the Duel screen: "Higher total of miles wins · target 100 miles". */
export function scoringText(d: Duel): string | null {
  if (isTogether(d)) {
    if (!d.unit) return 'Both of you do every check-in';
    return `Shared total of ${d.unit}${d.target ? ` · target ${amountText(d.target, d.unit)}` : ''}`;
  }
  if (!d.unit) return null;
  return `Higher total of ${d.unit} wins${d.target ? ` · target ${amountText(d.target, d.unit)}` : ''}`;
}

/** What a check-in logged: "3.5 miles" in a number duel, "20 min" otherwise. */
export const loggedText = (d: Duel, entry: { amount: number | null; minutes: number }) =>
  d.unit && entry.amount != null ? amountText(entry.amount, d.unit) : `${entry.minutes} min`;

/** The goal suggested for a number duel: "100 miles" with a target, "Most miles" without. */
export const numberGoal = (unit: string, target: number | null, mode: DuelMode = 'compete') =>
  mode === 'together'
    ? `${target ? amountText(target, unit) : unit} together`
    : target
      ? amountText(target, unit)
      : `Most ${unit}`;

export const isLive = (d: Duel) => d.status === 'active' && d.today < d.lengthDays;
export const checkedInToday = (d: Duel) => d.myDays.includes(d.today);
export const restingToday = (d: Duel) => d.myRestDays.includes(d.today);
/** A weekly or "N times a week" duel counts check-ins, not days: it has slots, and the days between are free. */
export const countsSlots = (d: Duel) => d.frequency !== 'daily';
export const allCheckInsDone = (d: Duel) => d.myDays.length >= d.slots;
/** Check-ins due in each week (from the start) of a weekly or N-times-a-week duel; a last partial week allows no more
 *  than its days. Mirrors week_quotas in api/app/logic.py. */
export function weekQuotas(d: Duel): number[] {
  const perWeek = d.frequency === 'weekly' ? 1 : d.frequency === 'perWeek' ? d.timesPerWeek ?? 0 : 0;
  return Array.from({ length: Math.ceil(d.lengthDays / 7) }, (_, w) => Math.min(perWeek, d.lengthDays - w * 7, 7));
}
/** This week's check-ins are all done (only for weekly / N-times-a-week duels; a daily duel is one a day). */
export function weekDone(d: Duel): boolean {
  if (!countsSlots(d)) return false;
  const week = Math.floor(d.today / 7);
  return d.myDays.filter((day) => Math.floor(day / 7) === week).length >= (weekQuotas(d)[week] ?? 0);
}
export const needsCheckIn = (d: Duel) => isLive(d) && !checkedInToday(d) && !restingToday(d) && !allCheckInsDone(d) && !weekDone(d);

/** Green when tied or ahead, maroon when behind. */
export function scoreColor(d: Duel): ColorName {
  if (isTogether(d)) return 'success'; // nobody is behind in a Together duel
  return myScore(d) >= theirScore(d) ? 'success' : 'maroonBright';
}

/** My dots: one per day when daily (orange ring on today while the duel is live), otherwise one per check-in slot. */
export function myDayStates(d: Duel): DayState[] {
  if (countsSlots(d)) return buildSlots(d.myDays.length, d.slots, needsCheckIn(d));
  return buildDays(d.myDays, isLive(d) ? d.today : undefined, d.myRestDays, d.lengthDays);
}

export function theirDayStates(d: Duel): DayState[] {
  if (countsSlots(d)) return buildSlots(d.theirDays.length, d.slots, false);
  return buildDays(d.theirDays, undefined, [], d.lengthDays);
}

/** The goal as the players wrote it, or the suggestion built from the hobby and minutes. */
export const goalText = (d: Duel) =>
  d.goal ?? (d.unit ? numberGoal(d.unit, d.target, d.mode) : defaultGoal(d.hobbyId, d.minutes, d.customHobby ?? undefined, d.frequency, d.timesPerWeek));

/** The display name for the hobby: the custom name the user typed, or the catalog label. */
export const hobbyLabel = (d: Duel) => d.customHobby ?? hobbyById(d.hobbyId).label;

/** The goal an "easier win" rematch starts with (the API computes the same). */
export const easierGoalFor = (d: Duel) =>
  easierGoalText(d.goal, d.minutes, easierMinutes(d.minutes)) ??
  defaultGoal(d.hobbyId, easierMinutes(d.minutes), d.customHobby ?? undefined, d.frequency, d.timesPerWeek);

/** For a code invite nobody has accepted yet: "Invite sent · code K3X9". */
export const pendingInviteLabel = (d: Duel) => (d.findPartner ? 'Posted on Explore · waiting for a partner' : `Invite sent${d.inviteCode ? ` · code ${d.inviteCode}` : ''}`);

/** "You lead by 1", "Tied", or "Eleanor leads by 2". */
export function leadLabel(d: Duel): string {
  if (isTogether(d)) return togetherLabel(d);
  const diff = Math.round((myScore(d) - theirScore(d)) * 100) / 100;
  const by = (n: number) => (d.unit ? amountText(n, d.unit) : String(n));
  return diff === 0 ? 'Tied' : diff > 0 ? `You lead by ${by(diff)}` : `${friendName(d)} leads by ${by(-diff)}`;
}

/** Where a Together duel stands: "60.5 miles to go together", "Target reached together", "39.5 pages together", or each
 *  player's check-ins ("You 3/7 · Sam 2/7"). */
export function togetherLabel(d: Duel): string {
  if (d.unit) {
    const team = teamTotal(d);
    if (!d.target) return `${amountText(team, d.unit)} together`;
    const left = Math.round((d.target - team) * 100) / 100;
    return left <= 0 ? 'Target reached together' : `${amountText(left, d.unit)} to go together`;
  }
  return `You ${d.myDays.length}/${d.slots} · ${friendName(d)} ${d.theirDays.length}/${d.slots}`;
}

/** "vs Sam" in a Compete duel, "with Sam" in a Together one. */
export const withText = (d: Duel) => `${isTogether(d) ? 'with' : 'vs'} ${friendName(d)}`;

/** The bars under the score in a number duel: one per player in Compete, one shared bar in Together. */
export function totalRows(d: Duel): { key: string; label: string; value: string; progress: number; tone: 'you' | 'opponent' }[] {
  if (!d.unit) return [];
  if (isTogether(d)) {
    const team = teamTotal(d);
    return [
      {
        key: 'team',
        label: `Together · you ${formatAmount(myScore(d))}, ${friendName(d)} ${formatAmount(theirScore(d))}`,
        value: totalText(d, team),
        progress: d.target ? Math.min(1, team / d.target) : team > 0 ? 1 : 0,
        tone: 'you',
      },
    ];
  }
  return [
    { key: 'me', label: 'You', value: totalText(d, myScore(d)), progress: totalProgress(d, myScore(d)), tone: 'you' },
    { key: 'them', label: friendName(d), value: totalText(d, theirScore(d)), progress: totalProgress(d, theirScore(d)), tone: 'opponent' },
  ];
}

/** How a finished duel ended, in a few words (Recap): "You won", "Tied", "You both made it", "Sam made it"... */
export function resultLabel(d: Duel): string {
  const r = d.result;
  if (!r) return '';
  if (isTogether(d)) {
    if (r.completed === 'both') return d.unit ? 'Done together' : 'You both made it';
    if (r.completed === 'me') return 'You made it';
    if (r.completed === 'them') return `${friendName(d)} made it`;
    if (r.completed === 'neither') return 'Not completed';
    return d.unit ? `${amountText(teamTotal(d), d.unit)} together` : 'Together';
  }
  return r.winner === 'me' ? 'You won' : r.winner === 'them' ? `${friendName(d)} won` : 'Tied';
}

/** "2 days left" after today, or "Last day" (a 7-day duel on day 5 has 2 days left). */
export function daysLeftLabel(d: Duel): string {
  const left = d.lengthDays - 1 - d.today;
  return left <= 0 ? 'Last day' : left === 1 ? '1 day left' : `${left} days left`;
}

/** The other player's name for sentences ("Sam gets a tap to confirm it"). */
export const friendName = (d: Duel) => d.opponent?.name ?? 'Your friend';

/** One letter per duel day, starting from the weekday the duel started on (M T W T F S S for a duel that began on a Monday). */
export function weekdayLetters(startedAt: string | null, days = 7): string[] {
  const start = startedAt ? new Date(startedAt) : new Date();
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(start.getTime());
    d.setDate(d.getDate() + i);
    return d.toLocaleDateString('en-US', { weekday: 'narrow' });
  });
}

/** The weekday the duel's last day falls on ("Saturday"). */
export function lastDayName(startedAt: string | null, days = 7): string {
  const d = startedAt ? new Date(startedAt) : new Date();
  d.setDate(d.getDate() + days - 1);
  return d.toLocaleDateString('en-US', { weekday: 'long' });
}

/** The small chip on a duel card: who verifies ("Sam confirms"), or the method when nobody confirms. */
export function verificationChip(d: Duel): string {
  if (d.verification === 'mutual') return `${friendName(d)} confirms`;
  return d.verification === 'photo' ? 'Photo check-ins' : VERIFICATIONS.honor.label;
}

/** "How check-ins work" on the Duel screen, for the agreed method. */
export function howCheckInsWork(d: Duel): string {
  const name = friendName(d);
  if (d.verification === 'photo') return `Add a photo when you check in. ${name} accepts or declines it; a declined photo doesn’t count, and you can retake it that day.`;
  if (d.verification === 'honor') return 'Honor system: a check-in counts as soon as you tap. Nobody confirms.';
  return `${name} confirms yours, you confirm theirs. A day counts for you once they confirm it.`;
}
