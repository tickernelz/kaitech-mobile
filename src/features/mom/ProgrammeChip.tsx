import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { radius, space, useTheme } from '../../theme';
import { ChoiceSheet } from '../../ui/ChoiceSheet';
import { Icon } from '../../ui/icons';
import { Pressable } from '../../ui/Pressable';
import { Text } from '../../ui/Text';

export const allProgrammes = 'all';

export function ProgrammeChip({
  programmes,
  value,
  onChange,
  testID,
}: {
  programmes: { id: number; name: string }[] | undefined;
  value: string;
  onChange: (next: string) => void;
  testID: string;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const name = value === allProgrammes ? t('mom.allProgrammes') : programmes?.find((row) => String(row.id) === value)?.name ?? t('mom.allProgrammes');
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('mom.pickProgramme')}
        onPress={() => setOpen(true)}
        hitSlop={chipSlop}
        testID={testID}
        style={({ pressed }) => [styles.chip, { backgroundColor: pressed ? colors.surface2 : colors.spineChip }]}>
        <View style={[styles.dot, { backgroundColor: colors.focus }]} />
        <Text variant="footnote" numberOfLines={1} maxFontSizeMultiplier={1.3} style={[styles.name, { color: colors.onSpine }]}>
          {name}
        </Text>
        <Icon name="chevronDown" size={16} color={colors.spineSoft} />
      </Pressable>
      {open ? (
        <ChoiceSheet
          title={t('mom.pickProgramme')}
          options={[{ value: allProgrammes, label: t('mom.allProgrammes') }, ...(programmes ?? []).map((row) => ({ value: String(row.id), label: row.name }))]}
          value={value}
          onPick={(next) => {
            onChange(next);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
          testID={`${testID}-sheet`}
        />
      ) : null}
    </>
  );
}

const chipHeight = 32;
const chipSlop = { top: 8, bottom: 8, left: 0, right: 0 };

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: space.x6, minHeight: chipHeight, paddingHorizontal: space.x10, borderRadius: radius.pill, maxWidth: 170 },
  dot: { width: 6, height: 6, borderRadius: radius.pill },
  name: { flexShrink: 1 },
});
