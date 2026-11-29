import type { IconName } from '../../ui/icons';
import type { ActivityState } from './odoo';

const byCategory: Record<string, IconName> = { phonecall: 'phone', meeting: 'meeting', upload_file: 'cloudUpload', grant_approval: 'sign' };

export function iconOfCategory(category: string): IconName {
  return byCategory[category] ?? 'task';
}

export function iconOfActivity(category: string, state: ActivityState): IconName {
  return state === 'overdue' ? 'alert' : iconOfCategory(category);
}
