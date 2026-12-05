import { useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { radius, space, stroke, useTheme } from '../theme';
import { duration, easing } from '../theme/motion';
import { Icon } from '../ui/icons';
import { Pressable } from '../ui/Pressable';
import { Text } from '../ui/Text';
import { tabBarRowHeight } from './tabBar';
import { TabBadge } from './TabBadge';
import { badgeText, tabIcons } from './tabs';
import { useTabBar, type BarTab } from './useTabBar';

function Slot({ tab, reduceMotion }: { tab: BarTab; reduceMotion: boolean }) {
  const { colors } = useTheme();
  const shown = useSharedValue(tab.focused ? 1 : 0);
  useEffect(() => {
    const target = tab.focused ? 1 : 0;
    shown.set(reduceMotion ? target : withTiming(target, { duration: duration.base, easing: easing.standard }));
  }, [tab.focused, reduceMotion, shown]);
  const indicator = useAnimatedStyle(() => ({ opacity: shown.get(), transform: [{ scaleX: 0.6 + 0.4 * shown.get() }] }));
  return (
    <Pressable
      onPress={tab.press}
      accessibilityRole="tab"
      accessibilityState={{ selected: tab.focused }}
      accessibilityLabel={tab.spoken}
      android_ripple={{ color: `${colors.ink}1A`, foreground: true }}
      style={styles.slot}
      testID={`tab-button-${tab.name}`}>
      <View collapsable={false} style={styles.icon}>
        <Animated.View collapsable={false} style={[styles.indicator, { backgroundColor: colors.select }, indicator]} testID={`tab-highlight-${tab.name}`} />
        <Icon name={tabIcons[tab.name]} color={tab.focused ? colors.selectInk : colors.inkSoft} variant={tab.focused ? 'fill' : 'line'} />
        <TabBadge name={tab.name} text={badgeText(tab.count)} reduceMotion={reduceMotion} style={styles.badge} />
      </View>
      <Text
        variant="label"
        numberOfLines={1}
        maxFontSizeMultiplier={1.3}
        style={[styles.label, { color: tab.focused ? colors.ink : colors.inkSoft }]}
        testID={`tab-label-${tab.name}`}>
        {tab.label}
      </Text>
    </Pressable>
  );
}

export function NavBar() {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const bar = useTabBar();
  const { hidden, cover } = bar;
  const lift = useAnimatedStyle(() => ({ opacity: 1 - hidden.get(), transform: [{ translateY: hidden.get() * cover }] }));
  return (
    <Animated.View
      pointerEvents={bar.keyboard ? 'none' : 'box-none'}
      testID="tab-bar"
      style={[
        styles.wrap,
        { paddingBottom: bar.bottomInset, paddingLeft: bar.sideInsets.left, paddingRight: bar.sideInsets.right, backgroundColor: colors.surface, borderColor: colors.line },
        lift,
      ]}>
      <View accessibilityRole="tablist" style={[styles.row, { height: tabBarRowHeight(fontScale) }]} testID="navigation-bar">
        {bar.items.map((tab) => (
          <Slot key={tab.name} tab={tab} reduceMotion={bar.reduceMotion} />
        ))}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopWidth: stroke.thin },
  row: { flexDirection: 'row', paddingTop: space.x10, paddingHorizontal: space.sm },
  slot: { flex: 1, alignItems: 'center', justifyContent: 'flex-start', gap: space.xs },
  icon: { width: 64, height: 32, alignItems: 'center', justifyContent: 'center' },
  indicator: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: radius.pill },
  badge: { top: 0, left: 38 },
  label: { maxWidth: '100%', paddingHorizontal: space.xs },
});
