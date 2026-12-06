import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useOneLineUntilScaled } from '../layout/windowClass';
import { radius, space, stroke, useTheme, type Colors } from '../theme';
import { Icon, type IconName } from './icons';
import { Pressable } from './Pressable';
import { Text } from './Text';

export type RowTile = { icon: IconName; fill: keyof Colors; ink: keyof Colors };

export function TileGlyph({ tile, size = 40 }: { tile: RowTile; size?: number }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.tile, { width: size, height: size, backgroundColor: colors[tile.fill] }]}>
      <Icon name={tile.icon} size={22} color={colors[tile.ink]} />
    </View>
  );
}

export function GroupRow({
  first,
  last,
  lead,
  title,
  meta,
  onPress,
  more,
  spoken,
  selected,
  testID,
}: {
  first: boolean;
  last: boolean;
  lead: ReactNode;
  title: string;
  meta?: string;
  onPress?: () => void;
  more?: { label: string; onPress: () => void };
  spoken?: string;
  selected?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  const lines = useOneLineUntilScaled();
  return (
    <View style={[styles.frame, { backgroundColor: selected ? colors.select : colors.surface, borderColor: colors.line }, first && styles.top, last && styles.bottom]} testID={testID ? `${testID}-frame` : undefined}>
      {first ? null : <View style={[styles.rule, { backgroundColor: colors.line }]} />}
      <Pressable
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={spoken ?? [title, meta].filter(Boolean).join(', ')}
        accessibilityState={selected === undefined ? undefined : { selected }}
        disabled={!onPress}
        onPress={onPress}
        style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surface2 }, first && styles.topInner, last && styles.bottomInner]}
        testID={testID}>
        {lead}
        <View style={styles.text}>
          <Text variant="row" numberOfLines={lines}>
            {title}
          </Text>
          {meta ? (
            <Text variant="footnote" tone="inkSoft" numberOfLines={lines}>
              {meta}
            </Text>
          ) : null}
        </View>
        {more ? null : <View style={styles.end} />}
      </Pressable>
      {more ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={more.label}
          onPress={more.onPress}
          style={({ pressed }) => [styles.more, pressed && { backgroundColor: colors.surface2 }]}
          testID={testID ? `${testID}-more` : undefined}>
          <Icon name="moreVertical" size={20} color={colors.inkSoft} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { flexDirection: 'row', alignItems: 'center', borderLeftWidth: stroke.thin, borderRightWidth: stroke.thin },
  top: { borderTopWidth: stroke.thin, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  bottom: { borderBottomWidth: stroke.thin, borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card },
  topInner: { borderTopLeftRadius: radius.card },
  bottomInner: { borderBottomLeftRadius: radius.card },
  rule: { position: 'absolute', top: 0, left: 64, right: 0, height: stroke.thin },
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64, paddingVertical: space.sm, paddingLeft: space.md },
  tile: { borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: space.xs },
  end: { width: space.md },
  more: { width: 48, height: 48, marginRight: 2, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
