import { StyleSheet, View } from 'react-native';
import { useTabBarSpace } from '../layout/tabBar';
import { elevation, radius, space, useTheme } from '../theme';
import { fabSize } from './fabSpace';
import { Icon, type IconName } from './icons';
import { useBottomInset } from './insets';
import { Pressable } from './Pressable';
import { Text } from './Text';

export function Fab({ icon, label, onPress, testID }: { icon: IconName; label: string; onPress: () => void; testID?: string }) {
  const { colors } = useTheme();
  const tabSpace = useTabBarSpace();
  const clear = useBottomInset(space.lg);
  const bottom = tabSpace ? tabSpace + space.lg : clear;
  return (
    <View style={[styles.fab, { bottom, backgroundColor: colors.primary }]} testID={testID ? `${testID}-surface` : undefined}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        android_ripple={{ color: `${colors.onPrimary}33`, foreground: true }}
        style={({ pressed }) => [styles.press, pressed && { backgroundColor: colors.primaryPressed }]}
        testID={testID}>
        <Icon name={icon} size={24} color={colors.onPrimary} />
        <Text variant="headline" numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ color: colors.onPrimary }}>
          {label}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  fab: { position: 'absolute', right: space.lg, minHeight: fabSize, maxWidth: '70%', borderRadius: radius.fab, overflow: 'hidden', elevation: elevation.floating },
  press: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: fabSize, paddingHorizontal: space.lg },
});
