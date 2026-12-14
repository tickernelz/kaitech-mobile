import { update, useResource } from '../../api/resource';
import type { Account } from '../../auth/oauth';
import { accountKnown } from '../../auth/session';
import { useCan } from '../../auth/useAccess';
import { lateOutsideTasks, overview, systray } from './odoo';
import { useLateTasks } from '../tasks/useTasks';

const systrayPath = 'activity.systray';

async function overviewAndBadge(account: Account) {
  const answer = await overview(account);
  if (accountKnown(account.id)) update(`${account.id}:${systrayPath}`, () => ({ groups: answer.groups, meetings: answer.meetings }));
  return answer;
}

export function useActivityOverview(enabled = true) {
  return useResource(enabled ? 'activity.odoo' : null, overviewAndBadge, 60_000, true);
}

export function useLateActivities(): number {
  const team = useCan('team');
  const counts = useResource(team ? systrayPath : null, systray, 60_000);
  const tasks = useLateTasks(team);
  return (counts.data ? lateOutsideTasks(counts.data.groups) : 0) + tasks;
}
