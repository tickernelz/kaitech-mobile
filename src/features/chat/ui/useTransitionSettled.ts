import { useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';

export const settleCapMs = 1000;

export function useTransitionSettled(): boolean {
  const navigation = useNavigation();
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (settled) return;
    const done = () => setSettled(true);
    const timer = setTimeout(done, settleCapMs);
    const off = navigation.addListener('transitionEnd' as never, done);
    return () => {
      clearTimeout(timer);
      off();
    };
  }, [navigation, settled]);
  return settled;
}
