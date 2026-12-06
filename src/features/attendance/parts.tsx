import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useOneLineUntilScaled } from '../../layout/windowClass';
import { radius, space, stroke, useTheme } from '../../theme';
import { Icon, type IconName } from '../../ui/icons';
import { useBottomInset } from '../../ui/insets';
import { Pressable } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { band } from './format';

type Tone = 'ok' | 'warn' | 'danger' | 'neutral' | 'select';

export function Group({ children, testID }: { children: ReactNode; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.group, { backgroundColor: colors.surface, borderColor: colors.line }]} testID={testID}>
      {children}
    </View>
  );
}

export function DataRow({ label, value, first, testID }: { label: string; value: string; first?: boolean; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.data} accessible accessibilityLabel={`${label}, ${value}`} testID={testID}>
      {first ? null : <View style={[styles.dataRule, { backgroundColor: colors.line }]} />}
      <Text variant="callout" tone="inkSoft">
        {label}
      </Text>
      <Text variant="button" style={styles.value}>
        {value}
      </Text>
    </View>
  );
}

export function TileRow({
  icon,
  tone,
  title,
  detail,
  first,
  busy,
  trailing,
  onPress,
  hint,
  testID,
}: {
  icon: IconName;
  tone: Tone;
  title: string;
  detail?: string | null;
  first?: boolean;
  busy?: boolean;
  trailing?: ReactNode;
  onPress?: () => void;
  hint?: string;
  testID?: string;
}) {
  const { colors } = useTheme();
  const lines = useOneLineUntilScaled();
  const look = band(colors, tone);
  const body = (
    <>
      <View style={[styles.tile, { backgroundColor: look.fill }]}>
        <Icon name={icon} size={22} color={look.ink} />
      </View>
      <View style={styles.text}>
        <Text variant="row" numberOfLines={lines}>
          {title}
        </Text>
        {detail ? (
          <Text variant="footnote" tone="inkSoft" numberOfLines={lines + 1}>
            {detail}
          </Text>
        ) : null}
      </View>
      {busy ? <ActivityIndicator color={colors.inkSoft} /> : trailing}
    </>
  );
  return (
    <>
      {first ? null : (
        <View style={styles.ruleRow}>
          <View style={[styles.rule, { backgroundColor: colors.line }]} />
        </View>
      )}
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={[title, detail].filter(Boolean).join(', ')}
          accessibilityHint={hint}
          onPress={onPress}
          style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surface2 }]}
          testID={testID}>
          {body}
        </Pressable>
      ) : (
        <View style={styles.row} accessible accessibilityLabel={[title, detail].filter(Boolean).join(', ')} testID={testID}>
          {body}
        </View>
      )}
    </>
  );
}

export function InfoNote({ text, testID }: { text: string; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.note, { backgroundColor: colors.neutralBand }]} testID={testID}>
      <Icon name="info" size={20} color={colors.neutralInk} />
      <Text variant="footnote" tone="neutralInk" style={styles.text}>
        {text}
      </Text>
    </View>
  );
}

export function ActionBar({ children, testID }: { children: ReactNode; testID?: string }) {
  const { colors } = useTheme();
  const bottom = useBottomInset(space.x20);
  return (
    <View style={[styles.bar, { backgroundColor: colors.surface, borderColor: colors.line, paddingBottom: bottom }]} testID={testID}>
      {children}
    </View>
  );
}

export function RoundMark({ icon, tone, size, glyph }: { icon: IconName; tone: Tone; size: number; glyph: 32 | 48 }) {
  const { colors } = useTheme();
  const look = band(colors, tone);
  return (
    <View style={[styles.mark, { width: size, height: size, borderRadius: size / 2, backgroundColor: look.fill }]} importantForAccessibility="no-hide-descendants">
      <Icon name={icon} size={glyph} color={look.ink} />
    </View>
  );
}

export const rowStyles = StyleSheet.create({
  content: { paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.md, gap: space.x14, width: '100%', maxWidth: 560, alignSelf: 'center' },
  fill: { flex: 1 },
});

const styles = StyleSheet.create({
  group: { borderRadius: radius.card, borderWidth: stroke.thin, overflow: 'hidden' },
  data: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.x10, paddingHorizontal: space.x14, minHeight: 42 },
  dataRule: { position: 'absolute', top: 0, left: space.x14, right: 0, height: stroke.thin },
  value: { flexShrink: 1, marginLeft: 'auto', textAlign: 'right' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, minHeight: 64 },
  ruleRow: { paddingLeft: space.xxl * 2 },
  rule: { height: stroke.thin },
  tile: { width: 40, height: 40, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: space.xs },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.x10, paddingVertical: space.x10, paddingHorizontal: space.md, borderRadius: radius.card },
  bar: { flexDirection: 'row', gap: space.x10, paddingTop: space.x10, paddingHorizontal: space.lg, borderTopWidth: stroke.thin },
  mark: { alignItems: 'center', justifyContent: 'center' },
});
