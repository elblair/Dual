import { Pressable, ScrollView, View } from 'react-native';
import { PenLine } from 'lucide-react-native';
import { hobbyById, templateSummary, TEMPLATES, type ChallengeTemplate } from '@/data/catalog';
import { useTheme } from '@/theme';
import { Text } from './Text';

interface TemplatePickerProps {
  /** The template in use, or null when starting from scratch. */
  value: string | null;
  onPick: (template: ChallengeTemplate) => void;
  onScratch: () => void;
}

/**
 * Challenge templates on the Hobby step (SCRUM-46): a sideways row of starting points from the fixed catalog, with
 * "Start from scratch" first. Picking one fills in the settings below, which all stay editable.
 */
export function TemplatePicker({ value, onPick, onScratch }: TemplatePickerProps) {
  const t = useTheme();
  const card = (selected: boolean) => ({
    width: t.sizes.templateCard,
    gap: t.spacing.s6,
    padding: t.spacing.lg,
    borderRadius: t.radii.lg,
    borderWidth: t.borders.thick,
    borderColor: selected ? t.colors.maroon : t.colors.mutedSoft,
    backgroundColor: selected ? t.colors.maroonTint : t.colors.surface,
  });

  return (
    <View style={{ gap: t.spacing.sm }}>
      <Text variant="caption" color="muted">
        Start from a template
      </Text>
      {/* Bleeds to the screen edges so the row can scroll past the side padding. */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -t.spacing.gutter }}
        contentContainerStyle={{ gap: t.spacing.sm, paddingHorizontal: t.spacing.gutter }}
      >
        <Pressable accessibilityRole="radio" accessibilityState={{ selected: value === null }} onPress={onScratch} style={card(value === null)}>
          <PenLine size={t.sizes.icon.md} color={t.colors.ink} strokeWidth={2} />
          <Text variant="bodyStrong">Start from scratch</Text>
          <Text variant="caption" color="muted">
            Pick everything yourself.
          </Text>
        </Pressable>
        {TEMPLATES.map((tpl) => {
          const selected = value === tpl.id;
          return (
            <Pressable key={tpl.id} accessibilityRole="radio" accessibilityState={{ selected }} onPress={() => onPick(tpl)} style={card(selected)}>
              <Text variant="bodyStrong">{hobbyById(tpl.hobbyId).emoji}</Text>
              <Text variant="bodyStrong" numberOfLines={2}>
                {tpl.title}
              </Text>
              <Text variant="caption" color="muted" numberOfLines={3}>
                {templateSummary(tpl)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <Text variant="caption" color="muted">
        Everything below stays editable.
      </Text>
    </View>
  );
}
