import { rpc } from '../../api/odoo';
import type { Account } from '../../auth/oauth';

export type Suggestion = {
  id: number;
  name: string;
  meetingId: number;
  meeting: string;
  proposedAt: string;
  urgency: string;
  ready: boolean;
};

type Named = { id: number; display_name: string } | false;
type Raw = { id: number; name: string; urgency: string | false; deadline: string | false; owner_profile_id: Named; meeting_id: Named; create_date: string };

const MODEL = 'ck.meeting.action';
export const suggestionLimit = 20;

export function suggestionDomain(userId: number): unknown[] {
  return [['state', '=', 'proposed'], ['drafted_by', '=', 'coworker'], '|', ['owner_profile_id.user_id', '=', userId], ['engagement_id.lead_id', '=', userId]];
}

export async function suggestions(account: Account): Promise<Suggestion[]> {
  const page = await rpc<{ records: Raw[] }>(account, MODEL, 'web_search_read', [], {
    domain: suggestionDomain(account.userId),
    specification: { name: {}, urgency: {}, deadline: {}, owner_profile_id: { fields: { display_name: {} } }, meeting_id: { fields: { display_name: {} } }, create_date: {} },
    order: 'create_date desc, id desc',
    limit: suggestionLimit,
  });
  return page.records.map((row) => ({
    id: row.id,
    name: row.name,
    meetingId: row.meeting_id ? row.meeting_id.id : 0,
    meeting: row.meeting_id ? row.meeting_id.display_name : '',
    proposedAt: row.create_date,
    urgency: row.urgency || '',
    ready: !!row.owner_profile_id && !!row.deadline,
  }));
}

export function acceptSuggestion(account: Account, id: number) {
  return rpc<unknown>(account, MODEL, 'action_accept_draft', [[id]]);
}

export function dropSuggestion(account: Account, id: number) {
  return rpc<unknown>(account, MODEL, 'unlink', [[id]]);
}
