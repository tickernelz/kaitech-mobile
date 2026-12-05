import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';
import { useKeyboardState } from 'react-native-keyboard-controller';
import { useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBottomInset } from '../ui/insets';
import { duration, easing } from '../theme/motion';
import { useReduceMotion } from '../theme/reduceMotion';
import { tabBarCover } from './tabBar';
import { useAccess } from '../auth/useAccess';
import { tabSpoken, tabsFor, type TabCount, type TabName } from './tabs';
import { useTab } from './useTab';
import { useTabCounts } from './useTabCounts';

export type BarTab = { name: TabName; focused: boolean; label: string; spoken: string; count: TabCount; press: () => void };

export type TabBarState = {
  items: BarTab[];
  hidden: SharedValue<number>;
  keyboard: boolean;
  bottomInset: number;
  cover: number;
  sideInsets: { left: number; right: number };
  reduceMotion: boolean;
};

function tick() {
  const done = Platform.OS === 'android' ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Virtual_Key) : Haptics.selectionAsync();
  void done.catch(() => undefined);
}

export function useTabBar(): TabBarState {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset(0);
  const reduceMotion = useReduceMotion();
  const keyboard = useKeyboardState((state) => state.isVisible);
  const counts = useTabCounts();
  const byName: Record<TabName, ReturnType<typeof useTab>> = { home: useTab('home'), chat: useTab('chat'), tasks: useTab('tasks'), work: useTab('work') };
  const tabs = tabsFor(useAccess());
  const hidden = useSharedValue(keyboard ? 1 : 0);
  useEffect(() => {
    const target = keyboard ? 1 : 0;
    hidden.set(reduceMotion ? target : withTiming(target, { duration: keyboard ? duration.quick : duration.base, easing: keyboard ? easing.exit : easing.standard }));
  }, [keyboard, reduceMotion, hidden]);
  const items = tabs.map((name): BarTab => {
    const count = counts[name];
    return {
      name,
      focused: byName[name].focused,
      label: t(`tabs.${name}`),
      spoken: tabSpoken(t, name, count),
      count,
      press: () => {
        if (byName[name].open()) tick();
      },
    };
  });
  return {
    items,
    hidden,
    keyboard,
    bottomInset,
    cover: tabBarCover(bottomInset),
    sideInsets: { left: insets.left, right: insets.right },
    reduceMotion,
  };
}
