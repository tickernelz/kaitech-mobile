import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler } from 'react-native';
import { useSession } from '../auth/session';
import { useWindowClass } from './windowClass';

export function useSplit<K extends string | number>(href: (key: K) => Href) {
  const router = useRouter();
  const { windowClass } = useWindowClass();
  const split = windowClass === 'expanded';
  const account = useSession().active?.id ?? null;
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
    if (wasSplit.current && !split && selected !== null) router.push(route.current(selected));
    wasSplit.current = split;
  }, [split, selected, router]);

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
