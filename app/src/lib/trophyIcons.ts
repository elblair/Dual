import { CalendarCheck, Compass, Crown, Flame, Footprints, HeartHandshake, ThumbsUp, Trophy, Users, Zap, type LucideIcon } from 'lucide-react-native';

/** One icon per trophy id (api/app/progression.py TROPHIES). An id missing here falls back to the trophy cup. */
export const trophyIcons: Record<string, LucideIcon> = {
  'first-step': Footprints,
  'first-win': Trophy,
  'perfect-week': CalendarCheck,
  'streak-7': Flame,
  'streak-30': Zap,
  'hat-trick': Crown,
  'social-butterfly': Users,
  'ride-or-die': HeartHandshake,
  explorer: Compass,
  'good-sport': ThumbsUp,
};

export const trophyIcon = (id: string): LucideIcon => trophyIcons[id] ?? Trophy;
