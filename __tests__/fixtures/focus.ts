import { useEffect } from 'react';

export const screenFocus = { focused: true };

export function useFocusEffect(effect: () => void | (() => void)) {
  const focused = screenFocus.focused;
  useEffect(() => (focused ? effect() : undefined), [effect, focused]);
}
