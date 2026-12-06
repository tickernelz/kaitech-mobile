import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { contrast, radius, space, stroke, useTheme } from '../../../theme';
import { Icon } from '../../../ui/icons';
import { Text } from '../../../ui/Text';

export const avatarSize = 26;
const badgeSize = 20;
const pinWidth = 96;
const half = pinWidth / 2;

function initialOf(name: string): string {
  return Array.from(name.trim())[0]?.toUpperCase() ?? '?';
}

export function Dot({ name, color, self = false }: { name: string; color: string; self?: boolean }) {
  const { colors } = useTheme();
  const fill = color || colors.primary;
  const ink = contrast(fill, colors.onFill) >= contrast(fill, colors.stage) ? colors.onFill : colors.stage;
  return (
    <View style={[styles.dot, { backgroundColor: fill, borderColor: self ? colors.primary : colors.surface, borderWidth: self ? 3 : 2 }]}>
      <Text variant="label" style={{ color: ink }}>
        {initialOf(name)}
      </Text>
    </View>
  );
}

export const AvatarDot = memo(function AvatarDot({ name, color, hand, self = false, testID }: { name: string; color: string; hand: boolean; self?: boolean; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View pointerEvents="none" style={styles.wrap} testID={testID}>
      <Dot name={name} color={color} self={self} />
      {hand ? (
        <View style={[styles.badge, { backgroundColor: colors.warnBand, borderColor: colors.surface }]} testID={testID ? `${testID}-hand` : undefined}>
          <Icon name="raiseHand" size={14} color={colors.warnInk} />
        </View>
      ) : null}
      <View style={[styles.name, { backgroundColor: colors.surface, borderColor: colors.line }]}>
        <Text variant="label" tone="ink" numberOfLines={1}>
          {name}
        </Text>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { width: pinWidth, alignItems: 'center', marginLeft: -half, marginTop: -avatarSize / 2 },
  dot: { width: avatarSize, height: avatarSize, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -badgeSize / 2, left: half + avatarSize / 2 - badgeSize / 2, width: badgeSize, height: badgeSize, borderRadius: radius.pill, borderWidth: stroke.thin, alignItems: 'center', justifyContent: 'center' },
  name: { marginTop: 2, maxWidth: pinWidth, paddingHorizontal: space.xs, borderRadius: radius.sm, borderWidth: stroke.thin },
});
