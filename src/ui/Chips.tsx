import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { radius, space, stroke, useTheme } from '../theme';
import { Icon } from './icons';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { band, chipBand, chipHeight, chipSlop, reach, touchTarget } from './touch';

export function ChipRow({
  inset = 0,
  reach: target = touchTarget,
  role,
  style,
  testID,
  children,
}: {
  inset?: number;
  reach?: number;
  role?: 'tablist' | 'radiogroup';
  style?: StyleProp<ViewStyle>;
  testID?: string;
  children: ReactNode;
}) {
  const edge = target === touchTarget ? chipBand : band(chipHeight, target);
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      accessibilityRole={role}
      testID={testID}
      style={[styles.bar, { marginVertical: edge.marginVertical, marginHorizontal: -inset }, style]}
      contentContainerStyle={[styles.chips, { paddingVertical: edge.paddingVertical, paddingHorizontal: inset }]}>
      {children}
    </ScrollView>
  );
}

export function FilterChip({
  label,
  selected,
  onPress,
  role = 'tab',
  tone,
  reach: target = touchTarget,
  lead,
  accessibilityLabel,
  testID,
  children,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  role?: 'tab' | 'radio';
  tone?: 'danger';
  reach?: number;
  lead?: ReactNode;
  accessibilityLabel?: string;
  testID?: string;
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={{ selected }}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      hitSlop={target === touchTarget ? chipSlop : reach(chipHeight, target, target)}
      testID={testID}
      style={[styles.chip, selected ? { backgroundColor: colors.select, borderColor: colors.select } : { borderColor: colors.line }]}>
      {selected ? <Icon name="check" size={16} color={colors.selectInk} /> : lead}
      <Text variant="button" style={{ color: selected ? colors.selectInk : tone === 'danger' ? colors.dangerInk : colors.inkSoft }}>
        {label}
      </Text>
      {children}
    </Pressable>
  );
}

export function ChipGroup({ testID, children }: { testID?: string; children: ReactNode }) {
  return (
    <View accessibilityRole="tablist" style={styles.group} testID={testID}>
      {children}
    </View>
  );
}

export function ChipSeparator() {
  const { colors } = useTheme();
  return <View style={[styles.separator, { backgroundColor: colors.line }]} />;
}

export function ChipChoices<T extends string | number>({
  options,
  value,
  onChange,
  role,
  inset,
  wrap,
  testID,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
  role: 'tab' | 'radio';
  inset?: number;
  wrap?: boolean;
  testID?: string;
}) {
  const chips = options.map((option) => (
    <FilterChip
      key={String(option.value)}
      label={option.label}
      selected={option.value === value}
      onPress={() => onChange(option.value)}
      role={role}
      testID={testID ? `${testID}-${option.value}` : undefined}
    />
  ));
  if (wrap) {
    return (
      <View accessibilityRole={role === 'tab' ? 'tablist' : 'radiogroup'} style={styles.wrap} testID={testID}>
        {chips}
      </View>
    );
  }
  return (
    <ChipRow inset={inset} role={role === 'tab' ? 'tablist' : 'radiogroup'}>
      {chips}
    </ChipRow>
  );
}

const styles = StyleSheet.create({
  bar: { flexGrow: 0 },
  chips: { gap: space.sm },
  group: { flexDirection: 'row', gap: space.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  separator: { width: stroke.thin, alignSelf: 'stretch', marginVertical: space.sm, marginHorizontal: space.xs },
  chip: { minHeight: chipHeight, minWidth: touchTarget, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs, paddingHorizontal: space.md, borderRadius: radius.field, borderWidth: stroke.thin },
});
