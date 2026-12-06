import { useEffect, useState } from 'react';

function untilNextMinute(skewMs: number): number {
  return 60_000 - ((Date.now() + skewMs) % 60_000) + 50;
}

export function useServerNow(skewMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      setNow(Date.now());
      timer = setTimeout(tick, untilNextMinute(skewMs));
    };
    timer = setTimeout(tick, untilNextMinute(skewMs));
    return () => clearTimeout(timer);
  }, [skewMs]);
  return now + skewMs;
}
