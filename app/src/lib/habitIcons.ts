import { Droplet, Footprints, Languages, Moon, Sparkles, type LucideIcon } from 'lucide-react-native';
import { hobbyIcons } from './hobbyIcons';

/** Icons for the community habits that no hobby icon fits; the rest use their first hobby's icon. */
const OWN: Record<string, LucideIcon> = {
  'walk-30': Footprints,
  'language-10': Languages,
  'water-8': Droplet,
  'screen-free-hour': Moon,
};

export function habitIcon(habit: { id: string; hobbyIds: string[] }): LucideIcon {
  return OWN[habit.id] ?? hobbyIcons[habit.hobbyIds[0]] ?? Sparkles;
}
