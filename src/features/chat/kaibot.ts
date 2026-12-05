import { route } from '../../api/odoo';
import { run } from './messageActions';

export type BotActionState = 'prepared' | 'done' | 'cancelled' | 'failed' | 'expired';

export type BotAction = {
  id: number;
  kind: string;
  state: BotActionState;
  title: string;
  lines: string[];
  canDecide: boolean;
  record: { model: string; id: number } | null;
  error: string | null;
};

const states: readonly BotActionState[] = ['prepared', 'done', 'cancelled', 'failed', 'expired'];
const maxIds = 200;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function botActionFrom(value: unknown): BotAction | null {
  if (!isRecord(value) || typeof value.id !== 'number' || value.kind !== 'task.create') return null;
  const state = states.find((candidate) => candidate === value.state);
  if (!state) return null;
  const record = isRecord(value.record) && typeof value.record.model === 'string' && typeof value.record.id === 'number' ? { model: value.record.model, id: value.record.id } : null;
  return {
    id: value.id,
    kind: value.kind,
    state,
    title: typeof value.title === 'string' ? value.title : '',
    lines: Array.isArray(value.lines) ? value.lines.filter((line): line is string => typeof line === 'string') : [],
    canDecide: value.can_decide === true,
    record,
    error: typeof value.error === 'string' && value.error ? value.error : null,
  };
}

export function botActionsFrom(body: unknown, asked: readonly number[]): Map<number, BotAction | null> {
  const out = new Map<number, BotAction | null>(asked.map((id) => [id, null]));
  if (!isRecord(body)) return out;
  for (const id of asked) out.set(id, botActionFrom(body[String(id)]));
  return out;
}

export function botActions(messageIds: number[]) {
  return run(async (account) => {
    const out = new Map<number, BotAction | null>();
    for (let at = 0; at < messageIds.length; at += maxIds) {
      const asked = messageIds.slice(at, at + maxIds);
      for (const [id, card] of botActionsFrom(await route<unknown>(account, '/kaitech_chat/bot/actions', { message_ids: asked }), asked)) out.set(id, card);
    }
    return out;
  });
}

export function decideBotAction(id: number, agree: boolean) {
  return run(async (account) => {
    const card = botActionFrom(await route<unknown>(account, `/kaitech_chat/bot/actions/${id}/${agree ? 'confirm' : 'cancel'}`, {}));
    if (!card) throw new Error('bot_action_invalid');
    return card;
  });
}

export function botActionNotice(payload: unknown): { messageId: number; action: BotAction } | null {
  if (!isRecord(payload) || typeof payload.message_id !== 'number') return null;
  const action = botActionFrom(payload.action);
  return action ? { messageId: payload.message_id, action } : null;
}
