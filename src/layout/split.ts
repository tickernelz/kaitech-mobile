import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { BackHandler } from 'react-native';
import { useSession } from '../auth/session';
import { useWindowClass } from './windowClass';

export function useScreenFocused(): RefObject<boolean> {
  const focused = useRef(false);
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      return () => {
        focused.current = false;
      };
    }, []),
  );
  return focused;
}

export function useSplit<K extends string | number>(href: (key: K) => Href) {
  const router = useRouter();
  const { windowClass } = useWindowClass();
  const split = windowClass === 'expanded';
  const account = useSession().active?.id ?? null;
  const focused = useScreenFocused();
  const [chosen, setChosen] = useState<{ account: string | null; key: K } | null>(null);
  const selected = chosen && chosen.account === account ? chosen.key : null;
  const route = useRef(href);
  useEffect(() => {
    route.current = href;
  });

  const open = useCallback(
    (key: K) => {
      if (split) setChosen({ account, key });
      else router.push(route.current(key));
    },
    [split, account, router],
  );
  const close = useCallback(() => setChosen(null), []);

  const wasSplit = useRef(split);
  useEffect(() => {
    const narrowed = wasSplit.current && !split;
    wasSplit.current = split;
    if (!narrowed || selected === null || !focused.current) return;
    setChosen(null);
    router.push(route.current(selected));
  }, [split, selected, router, focused]);

  useFocusEffect(
    useCallback(() => {
      if (!split || selected === null) return;
      const back = BackHandler.addEventListener('hardwareBackPress', () => {
        setChosen(null);
        return true;
      });
      return () => back.remove();
    }, [split, selected]),
  );

  return { split, selected: split ? selected : null, open, close };
}
