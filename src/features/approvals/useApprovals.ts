import { useMemo } from 'react';
import { invalidate, update, useResource } from '../../api/resource';
import type { Account } from '../../auth/oauth';
import { useCan } from '../../auth/useAccess';
import { detailPath, listPath, readPage, type ApprovalDetail, type ApprovalItem, type ApprovalPage, type Box } from './api';

export function useApprovalPage(box: Box, source: string | null, enabled = true) {
  return useResource<ApprovalPage>(enabled ? listPath(box, source) : null, (account) => readPage(account, box, source), 30_000, true);
}

export type Waiting = { available: boolean; count: number; items: ApprovalItem[]; refresh: () => Promise<void> };

export function useWaitingApprovals(): Waiting {
  const team = useCan('team');
  const page = useApprovalPage('waiting', null, team);
  const items = useMemo(() => (page.data?.items ?? []).filter((item) => item.needsMe), [page.data]);
  return { available: (page.data?.sources.length ?? 0) > 0, count: page.data?.waiting ?? 0, items, refresh: page.refresh };
}

export function settle(account: Account, approval: ApprovalDetail) {
  update<ApprovalDetail>(`${account.id}:${detailPath(approval.source, approval.id)}`, () => approval);
  invalidate(`${account.id}:approvals.waiting.`);
  invalidate(`${account.id}:approvals.mine.`);
  invalidate(`${account.id}:approvals.done.`);
}
