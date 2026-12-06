import { useCallback, useContext, useSyncExternalStore } from 'react';
import { NavigationContext } from 'expo-router/build/react-navigation/core/NavigationContext';

export function useScreenFocused(): boolean {
  const navigation = useContext(NavigationContext);
  const subscribe = useCallback(
    (notify: () => void) => {
      if (!navigation) return () => undefined;
      const stopFocus = navigation.addListener('focus', notify);
      const stopBlur = navigation.addListener('blur', notify);
      return () => {
        stopFocus();
        stopBlur();
      };
    },
    [navigation],
  );
  return useSyncExternalStore(subscribe, () => navigation?.isFocused() ?? true);
}
