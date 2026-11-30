import { startTransition, useEffect, useState } from 'react';

export function useStaged(total: number, first: number, step = first): number {
  const [shown, setShown] = useState(first);
  useEffect(() => {
    if (shown >= total) return;
    const idle = requestIdleCallback(() => startTransition(() => setShown((count) => count + step)));
    return () => cancelIdleCallback(idle);
  }, [shown, total, step]);
  return Math.min(shown, total);
}
