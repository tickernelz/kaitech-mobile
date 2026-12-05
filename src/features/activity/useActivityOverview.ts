import { update, useResource } from '../../api/resource';
import type { Account } from '../../auth/oauth';
import { accountKnown } from '../../auth/session';
import { useCan } from '../../auth/useAccess';
import { assignedByMe, followedByMe, lateCount, overview, systray } from './odoo';

const systrayPath = 'activity.systray';

async function overviewAndBadge(account: Account) {
  const answer = await overview(account);
  if (accountKnown(account.id)) update(`${account.id}:${systrayPath}`, () => ({ groups: answer.groups, meetings: answer.meetings }));
  return answer;
}

export function useActivityOverview(enabled = true) {
  return useResource(enabled ? 'activity.odoo' : null, overviewAndBadge, 60_000, true);
}

export function useAssignedByMe(enabled: boolean) {
  return useResource(enabled ? 'activity.assigned' : null, assignedByMe, 60_000, true);
}

export function useFollowedByMe(enabled: boolean) {
  return useResource(enabled ? 'activity.followed' : null, followedByMe, 60_000, true);
}

export function useLateActivities(): number {
  const counts = useResource(useCan('team') ? systrayPath : null, systray, 60_000);
  return counts.data ? lateCount(counts.data.groups) : 0;
}
