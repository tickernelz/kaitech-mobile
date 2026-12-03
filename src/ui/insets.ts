import { useContext } from 'react';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

function useInsetsOrZero() {
  return useContext(SafeAreaInsetsContext) ?? { top: 0, right: 0, bottom: 0, left: 0 };
}

export function useBottomInset(gap: number, keyboardVisible = false) {
  const { bottom } = useInsetsOrZero();
  return (keyboardVisible ? 0 : bottom) + gap;
}

export function useTopInset(gap: number) {
  return useInsetsOrZero().top + gap;
}
