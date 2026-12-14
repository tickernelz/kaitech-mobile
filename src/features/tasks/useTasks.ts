import { useCallback, useMemo, useState } from 'react';
import { useResource, type Resource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { lateTasks, tasks, type ProjectTask, type TaskPage, type TaskWhose } from './project';

export function taskPagePath(whose: TaskWhose): string {
  return `tasks.project.${whose}`;
}

export function useTaskPage(whose: TaskWhose, enabled = true): Resource<TaskPage> {
  return useResource(enabled ? taskPagePath(whose) : null, (account) => tasks(account, whose), 60_000, whose === 'mine');
}

export function useLateTasks(enabled = true): number {
  return useResource(enabled ? 'tasks.late' : null, (account) => lateTasks(account), 60_000).data ?? 0;
}

type Scope = { account: string; whose: TaskWhose; first: TaskPage };
type Older = Scope & { rows: ProjectTask[] };
type Failed = Scope & { error: unknown };

export type TaskList = {
  first: Resource<TaskPage>;
  rows: ProjectTask[] | undefined;
  more: boolean;
  loadingMore: boolean;
  loadMore: () => Promise<void>;
  failedMore: unknown;
};

function same(scope: Scope | null, account: string | undefined, whose: TaskWhose, first: TaskPage | undefined): boolean {
  return !!scope && !!first && scope.account === account && scope.whose === whose && scope.first === first;
}

export function useTaskList(whose: TaskWhose, enabled = true): TaskList {
  const { active } = useSession();
  const first = useTaskPage(whose, enabled);
  const [older, setOlder] = useState<Older | null>(null);
  const [failed, setFailed] = useState<Failed | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const data = first.data;
  const current = useMemo(() => (older && same(older, active?.id, whose, data) ? older.rows : []), [older, active?.id, whose, data]);
  const failedMore = failed && same(failed, active?.id, whose, data) ? failed.error : undefined;
  const rows = useMemo(() => {
    if (!data) return undefined;
    const seen = new Set<number>();
    return [...data.rows, ...current].filter((row) => (seen.has(row.id) ? false : (seen.add(row.id), true)));
  }, [data, current]);
  const more = !!data && !!rows && rows.length < data.total;
  const loadMore = useCallback(async () => {
    if (!active || !data || !rows || loadingMore || rows.length >= data.total) return;
    const scope = { account: active.id, whose, first: data };
    setLoadingMore(true);
    setFailed(null);
    try {
      const next = await tasks(active, whose, rows.length);
      setOlder({ ...scope, rows: [...current, ...next.rows] });
    } catch (error) {
      setFailed({ ...scope, error });
    } finally {
      setLoadingMore(false);
    }
  }, [active, data, rows, loadingMore, whose, current]);
  return { first, rows, more, loadingMore, loadMore, failedMore };
}
