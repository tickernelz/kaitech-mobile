import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useOneLineUntilScaled } from '../../layout/windowClass';
import { radius, space, stroke, useTheme } from '../../theme';
import { Chip } from '../../ui/Blocks';
import { useBottomInset } from '../../ui/insets';
import { Icon, type IconName } from '../../ui/icons';
import { Pressable } from '../../ui/Pressable';
import { Text } from '../../ui/Text';

export function DataRow({ label, value, first, onPress, testID }: { label: string; value: string; first?: boolean; onPress?: () => void; testID?: string }) {
  const { colors } = useTheme();
  const body = (
    <>
      {first ? null : <View style={[styles.rule, { backgroundColor: colors.line }]} />}
      <Text variant="callout" tone="inkSoft">
        {label}
      </Text>
      <Text variant="button" tone={onPress ? 'primary' : 'ink'} style={styles.value}>
        {value}
      </Text>
    </>
  );
  if (onPress) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}, ${value}`} onPress={onPress} style={({ pressed }) => [styles.data, pressed && { backgroundColor: colors.surface2 }]} testID={testID}>
        {body}
      </Pressable>
    );
  }
  return (
    <View style={styles.data} accessible accessibilityLabel={`${label}, ${value}`} testID={testID}>
      {body}
    </View>
  );
}

export function Group({ children, testID }: { children: ReactNode; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.group, { backgroundColor: colors.surface, borderColor: colors.line }]} testID={testID}>
      {children}
    </View>
  );
}

export function SectionTitle({ title, count, testID }: { title: string; count?: number; testID?: string }) {
  return (
    <View style={styles.sectionTitle} accessibilityRole="header" testID={testID}>
      <Text variant="headline" style={styles.fill}>
        {title}
      </Text>
      {count ? (
        <Text variant="button" tone="inkSoft">
          {count}
        </Text>
      ) : null}
    </View>
  );
}

export function Note({ icon, text, testID }: { icon: IconName; text: string; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.note, { backgroundColor: colors.neutralBand }]} testID={testID}>
      <Icon name={icon} size={20} color={colors.neutralInk} />
      <Text variant="footnote" tone="neutralInk" style={styles.fill}>
        {text}
      </Text>
    </View>
  );
}

export function ActionBar({ children, testID }: { children: ReactNode; testID?: string }) {
  const { colors } = useTheme();
  const bottom = useBottomInset(space.x10);
  return (
    <View style={[styles.bar, { backgroundColor: colors.surface, borderColor: colors.line, paddingBottom: bottom }]} testID={testID}>
      {children}
    </View>
  );
}

export function StepRow({ icon, tone, title, meta, first, testID }: { icon: IconName; tone: 'ok' | 'warn' | 'neutral'; title: string; meta: string; first: boolean; testID?: string }) {
  const { colors } = useTheme();
  const fill = { ok: colors.okBand, warn: colors.warnBand, neutral: colors.neutralBand }[tone];
  const ink = { ok: colors.okInk, warn: colors.warnInk, neutral: colors.neutralInk }[tone];
  return (
    <View style={styles.step} accessible accessibilityLabel={[title, meta].filter(Boolean).join(', ')} testID={testID}>
      {first ? null : <View style={[styles.rule, styles.stepRule, { backgroundColor: colors.line }]} />}
      <View style={[styles.stepTile, { backgroundColor: fill }]}>
        <Icon name={icon} size={20} color={ink} />
      </View>
      <View style={styles.texts}>
        <Text variant="row" numberOfLines={2}>
          {title}
        </Text>
        {meta ? (
          <Text variant="footnote" tone="inkSoft">
            {meta}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

export function ContractRow({
  title,
  icon,
  tile,
  chip,
  meta,
  first,
  last,
  onPress,
  testID,
}: {
  title: string;
  icon: IconName;
  tile: 'warn' | 'neutral';
  chip: { tone: 'neutral' | 'ok' | 'warn'; label: string };
  meta: string;
  first: boolean;
  last: boolean;
  onPress: () => void;
  testID: string;
}) {
  const { colors } = useTheme();
  const lines = useOneLineUntilScaled();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, chip.label, meta].filter(Boolean).join(', ')}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.surface2 : colors.surface, borderColor: colors.line }, first && styles.top, last && styles.bottom]}
      testID={testID}>
      {first ? null : <View style={[styles.rule, styles.rowRule, { backgroundColor: colors.line }]} />}
      <View style={[styles.tile, { backgroundColor: tile === 'warn' ? colors.warnBand : colors.neutralBand }]}>
        <Icon name={icon} size={22} color={tile === 'warn' ? colors.warnInk : colors.neutralInk} />
      </View>
      <View style={styles.texts}>
        <Text variant="row" numberOfLines={lines}>
          {title}
        </Text>
        <View style={styles.meta}>
          <Chip label={chip.label} tone={chip.tone} />
          {meta ? (
            <Text variant="footnote" tone="inkSoft">
              {meta}
            </Text>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  group: { borderRadius: radius.card, borderWidth: stroke.thin, overflow: 'hidden' },
  data: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.x10 + 1, paddingHorizontal: space.x14, minHeight: 42 },
  rule: { position: 'absolute', top: 0, left: space.x14, right: 0, height: stroke.thin },
  value: { flexShrink: 1, marginLeft: 'auto', textAlign: 'right' },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 2, minHeight: 24 },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.x10, borderRadius: radius.card, paddingVertical: space.x10, paddingHorizontal: space.md },
  bar: { flexDirection: 'row', gap: space.x10, paddingTop: space.x10, paddingHorizontal: space.lg, borderTopWidth: stroke.thin },
  step: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm, paddingHorizontal: space.md, minHeight: 56 },
  stepRule: { left: 60 },
  stepTile: { width: 36, height: 36, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' },
  texts: { flex: 1, gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderLeftWidth: stroke.thin, borderRightWidth: stroke.thin, minHeight: 64 },
  rowRule: { left: 64 },
  top: { borderTopWidth: stroke.thin, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  bottom: { borderBottomWidth: stroke.thin, borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card },
  tile: { width: 40, height: 40, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
});
