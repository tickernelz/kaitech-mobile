import { useEffect } from 'react';
import { peek, warm } from '../api/resource';
import { useSession } from '../auth/session';
import { useCan } from '../auth/useAccess';
import { panel, type Programme } from './discovery/api';
import { readProgrammes } from './discovery/programmes';
import { lastProgramme } from './discovery/store';
import { board, boardPageSize } from './mom/api';

const afterLaunchMs = 1500;

export function useTabWarmup() {
  const { active } = useSession();
  const team = useCan('team');
  useEffect(() => {
    if (!active || !team) return;
    let cancelled = false;
    let idle: number | null = null;
    const timer = setTimeout(() => {
      idle = requestIdleCallback(async () => {
        void warm(active, `mom.board.${boardPageSize}`, (account) => board(account, boardPageSize));
        await warm(active, 'discovery.programmes', readProgrammes, 60_000);
        if (cancelled) return;
        const rows = peek<Programme[]>(active, 'discovery.programmes') ?? [];
        const remembered = lastProgramme(active.id);
        const current = rows.find((row) => row.id === remembered) ?? rows[0];
        if (current) void warm(active, `discovery.panel.${current.id}`, (account) => panel(account, current.id));
      });
    }, afterLaunchMs);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (idle !== null) cancelIdleCallback(idle);
    };
  }, [active, team]);
}
