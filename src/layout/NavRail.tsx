import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSession } from '../auth/session';
import { useAccess, useCan } from '../auth/useAccess';
import { useOpenRecorder } from '../features/mom/useOpenRecorder';
import { initials } from '../screens/initials';
import { radius, shadow, space, stroke, useTheme } from '../theme';
import { duration, easing } from '../theme/motion';
import { useReduceMotion } from '../theme/reduceMotion';
import { hideWhen, useCovered } from '../ui/cover';
import { Icon } from '../ui/icons';
import { useBottomInset } from '../ui/insets';
import { KMark } from '../ui/KMark';
import { Pressable } from '../ui/Pressable';
import { Text } from '../ui/Text';
import { TabBadge } from './TabBadge';
import { badgeText, routes, tabIcons, tabSpoken, tabsFor, type TabCount, type TabName } from './tabs';
import { useTab } from './useTab';
import { useTabCounts } from './useTabCounts';

function TabItem({ name, count }: { name: TabName; count: TabCount }) {
  const { focused, open } = useTab(name);
  return <RailItem name={name} count={count} focused={focused} open={open} />;
}

function StackItem({ name, count, tab }: { name: TabName; count: TabCount; tab: TabName }) {
  const router = useRouter();
  return <RailItem name={name} count={count} focused={name === tab} open={() => router.dismissTo(routes[name].href)} />;
}

function RailItem({ name, count, focused, open }: { name: TabName; count: TabCount; focused: boolean; open: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const shown = useSharedValue(focused ? 1 : 0);
  useEffect(() => {
    const target = focused ? 1 : 0;
    shown.set(reduceMotion ? target : withTiming(target, { duration: duration.base, easing: easing.standard }));
  }, [focused, reduceMotion, shown]);
  const indicator = useAnimatedStyle(() => ({ opacity: shown.get(), transform: [{ scaleX: 0.6 + 0.4 * shown.get() }] }));
  return (
    <Pressable
      onPress={open}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={tabSpoken(t, name, count)}
      android_ripple={{ color: `${colors.ink}1A`, foreground: true, borderless: true, radius: railWidth / 2 }}
      testID={`tab-button-${name}`}
      style={styles.item}>
      <View collapsable={false} style={styles.pill}>
        <Animated.View collapsable={false} style={[styles.indicator, { backgroundColor: colors.select }, indicator]} testID={`tab-highlight-${name}`} />
        <Icon name={tabIcons[name]} color={focused ? colors.selectInk : colors.inkSoft} variant={focused ? 'fill' : 'line'} />
        <TabBadge name={name} text={badgeText(count)} reduceMotion={reduceMotion} style={styles.badge} />
      </View>
      <Text variant="label" numberOfLines={1} maxFontSizeMultiplier={1.3} style={[styles.label, { color: focused ? colors.ink : colors.inkSoft }]} testID={`tab-label-${name}`}>
        {t(`tabs.${name}`)}
      </Text>
    </Pressable>
  );
}

function RecordButton() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const record = useOpenRecorder();
  return (
    <View style={[styles.fab, { backgroundColor: colors.primary }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('home.record')}
        onPress={record}
        android_ripple={{ color: `${colors.onPrimary}33`, foreground: true }}
        style={({ pressed }) => [styles.fabPress, pressed && { backgroundColor: colors.primaryPressed }]}
        testID="rail-record">
        <Icon name="mic" color={colors.onPrimary} variant="fill" />
      </Pressable>
    </View>
  );
}

function AccountButton() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const name = useSession().active?.name ?? '';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('tabs.profile')}
      onPress={() => router.push('/settings')}
      hitSlop={space.xs}
      style={({ pressed }) => [styles.avatar, { backgroundColor: pressed ? colors.surface2 : colors.select }]}
      testID="rail-account">
      {name ? (
        <Text variant="button" maxFontSizeMultiplier={1.3} style={{ color: colors.selectInk }}>
          {initials(name)}
        </Text>
      ) : (
        <Icon name="settings" color={colors.selectInk} />
      )}
    </Pressable>
  );
}

export function NavRail({ tab }: { tab?: TabName }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const covered = useCovered();
  const counts = useTabCounts();
  const access = useAccess();
  const team = useCan('team');
  const bottom = useBottomInset(space.xl);
  return (
    <View
      importantForAccessibility={hideWhen(covered)}
      style={[
        styles.rail,
        { backgroundColor: colors.surface, borderColor: colors.line, width: railWidth + insets.left, paddingLeft: insets.left, paddingTop: insets.top + space.x14, paddingBottom: bottom },
      ]}
      testID="navigation-rail">
      <KMark size={36} />
      {team ? <RecordButton /> : null}
      <View style={styles.gap} />
      <View accessibilityRole="tablist" style={styles.tabs}>
        {tabsFor(access).map((name) => (tab ? <StackItem key={name} name={name} count={counts[name]} tab={tab} /> : <TabItem key={name} name={name} count={counts[name]} />))}
      </View>
      <View style={styles.fill} />
      <AccountButton />
    </View>
  );
}

export const railWidth = 88;

const styles = StyleSheet.create({
  rail: { flexDirection: 'column', alignItems: 'center', gap: space.lg, borderRightWidth: stroke.thin },
  tabs: { alignSelf: 'stretch', alignItems: 'center', gap: space.lg },
  gap: { height: space.xs },
  fill: { flex: 1 },
  item: { width: railWidth, alignItems: 'center', gap: space.xs, minHeight: 52 },
  pill: { width: 56, height: 32, alignItems: 'center', justifyContent: 'center' },
  indicator: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: radius.pill },
  badge: { top: 0, left: 18 },
  label: { textAlign: 'center', maxWidth: '100%', paddingHorizontal: space.xs },
  fab: { width: 56, height: 56, borderRadius: radius.fab, boxShadow: shadow.fab },
  fabPress: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: radius.fab, overflow: 'hidden' },
  avatar: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
