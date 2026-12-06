import { router } from 'expo-router';
import type { defaultTabsSlotRender } from 'expo-router/ui';
import { memo, startTransition, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTheme } from '../theme';
import { duration, easing } from '../theme/motion';
import { useReduceMotion } from '../theme/reduceMotion';
import { TopAppBar } from '../ui/AppBar';
import { routes, tabsFor, type TabName } from './tabs';
import { useAccess } from '../auth/useAccess';

type SlotRender = typeof defaultTabsSlotRender;

const afterLaunchMs = 2500;

export function tabOfRoute(routeName: string): TabName | null {
  return (Object.keys(routes) as TabName[]).find((name) => routes[name].name === routeName) ?? null;
}

const SceneContent = memo(
  function SceneContent({ element }: { route: object; element: ReactNode }) {
    return <>{element}</>;
  },
  (before, after) => before.route === after.route,
);

function Placeholder({ tab }: { tab: TabName | null }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={[styles.fill, { backgroundColor: colors.canvas }]} testID="tab-placeholder">
      {tab ? <TopAppBar title={t(`tabs.${tab}`)} /> : null}
    </View>
  );
}

function TabScene({ tab, focused, started, testID, children }: { tab: TabName | null; focused: boolean; started: RefObject<boolean>; testID: string; children: ReactNode }) {
  const reduceMotion = useReduceMotion();
  const { colors } = useTheme();
  const shown = useSharedValue(1);
  const [wasFocused, setWasFocused] = useState(focused);
  const [leaving, setLeaving] = useState(false);
  if (wasFocused !== focused) {
    setWasFocused(focused);
    setLeaving(!focused && !reduceMotion);
  }
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setLeaving(false), duration.slow);
    return () => clearTimeout(timer);
  }, [leaving]);
  const before = useRef<boolean | null>(null);
  const [ready, setReady] = useState(() => !focused || !started.current);
  useLayoutEffect(() => {
    const entering = focused && (before.current === false || (before.current === null && started.current));
    before.current = focused;
    if (!entering || reduceMotion) return;
    shown.set(0);
    shown.set(withTiming(1, { duration: duration.slow, easing: easing.expo }));
  }, [focused, reduceMotion, shown, started]);
  useEffect(() => {
    if (ready) return;
    const frame = requestAnimationFrame(() => startTransition(() => setReady(true)));
    return () => cancelAnimationFrame(frame);
  }, [ready]);
  const scene = useAnimatedStyle(() => (shown.get() === 1 ? { opacity: 1, transform: [] } : { opacity: shown.get(), transform: [{ scale: 0.98 + 0.02 * shown.get() }] }));
  return (
    <View
      style={[styles.screen, focused ? styles.focused : leaving ? styles.leaving : styles.hidden]}
      pointerEvents={focused ? 'auto' : 'none'}
      importantForAccessibility={focused ? 'auto' : 'no-hide-descendants'}
      testID={testID}>
      <Animated.View style={[styles.fill, { backgroundColor: colors.canvas }, scene]}>{ready ? children : <Placeholder tab={tab} />}</Animated.View>
    </View>
  );
}

export function useTabPremount(): TabName[] {
  const tabs = tabsFor(useAccess());
  const [launched, setLaunched] = useState(false);
  const [mounted, setMounted] = useState<TabName[]>([]);
  const next = tabs.find((name) => !mounted.includes(name)) ?? null;
  useEffect(() => {
    const timer = setTimeout(() => setLaunched(true), afterLaunchMs);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!launched || !next) return;
    const idle = requestIdleCallback(() => {
      router.prefetch(routes[next].href);
      startTransition(() => setMounted((current) => (current.includes(next) ? current : [...current, next])));
    });
    return () => cancelIdleCallback(idle);
  }, [launched, next]);
  return mounted;
}

export function useTabScenes(): SlotRender {
  const started = useRef(false);
  const premounted = useTabPremount();
  useEffect(() => {
    started.current = true;
  }, []);
  return useCallback<SlotRender>(
    (descriptor, { isFocused, loaded }) => {
      const tab = tabOfRoute(descriptor.route.name);
      if (!isFocused && !loaded && !(tab !== null && premounted.includes(tab))) return null;
      return (
        <TabScene key={descriptor.route.key} tab={tab} focused={isFocused} started={started} testID={`screen-${descriptor.route.key}`}>
          <SceneContent route={descriptor.route} element={descriptor.render()} />
        </TabScene>
      );
    },
    [premounted],
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  screen: { flex: 1, height: '100%' },
  focused: { zIndex: 1, display: 'flex', flexShrink: 0, flexGrow: 1 },
  leaving: { ...StyleSheet.absoluteFill, zIndex: 0, display: 'flex' },
  hidden: { zIndex: -1, display: 'none', flexShrink: 1, flexGrow: 0 },
});
