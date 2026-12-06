import { StyleSheet, View } from 'react-native';
import { radius, space, useTheme } from '../theme';
import { Icon, type IconName } from '../ui/icons';
import { Text } from '../ui/Text';

export function EmptyPane({ icon, text, testID }: { icon: IconName; text: string; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.fill, { backgroundColor: colors.canvas }]} testID={testID}>
      <View style={[styles.tile, { backgroundColor: colors.surface2 }]}>
        <Icon name={icon} size={32} color={colors.inkSoft} />
      </View>
      <Text variant="callout" tone="inkSoft" style={styles.center}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md, padding: space.xl },
  tile: { width: 64, height: 64, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center', maxWidth: 320 },
});
