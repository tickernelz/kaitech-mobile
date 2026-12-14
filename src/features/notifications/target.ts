import { useRouter } from 'expo-router';
import * as Linking from 'expo-linking';
import { useCallback } from 'react';
import { useSession } from '../../auth/session';
import { useCan } from '../../auth/useAccess';
import { rememberProgramme } from '../discovery/store';

export type Target =
  | { kind: 'chat'; channelId: number; messageId?: number }
  | { kind: 'programme'; id: number }
  | { kind: 'task'; id: number }
  | { kind: 'web'; model: string; id: number }
  | null;

function idOf(value: unknown): number {
  const parsed = typeof value === 'string' ? Number(value) : value;
  return typeof parsed === 'number' && Number.isInteger(parsed) && parsed > 0 ? parsed : 0;
}

export function recordTarget(model: unknown, resId: unknown, messageId?: number): Target {
  const id = idOf(resId);
  if (typeof model !== 'string' || !model || !id) return null;
  if (model === 'discuss.channel') return messageId ? { kind: 'chat', channelId: id, messageId } : { kind: 'chat', channelId: id };
  if (model === 'ck.engagement') return { kind: 'programme', id };
  if (model === 'project.task') return { kind: 'task', id };
  return { kind: 'web', model, id };
}

export function pushTarget(data: Record<string, unknown>): Target {
  return recordTarget(data.model, data.res_id);
}

export function useOpenTarget() {
  const router = useRouter();
  const { active } = useSession();
  const team = useCan('team');
  return useCallback(
    async (target: Target) => {
      if (!target || !active) return;
      if (target.kind === 'chat') {
        router.navigate({ pathname: '/', params: target.messageId ? { channel: String(target.channelId), message: String(target.messageId) } : { channel: String(target.channelId) } });
      } else if (target.kind === 'programme') {
        rememberProgramme(active.id, target.id);
        router.navigate('/discovery');
      } else if (target.kind === 'task' && team) {
        router.push({ pathname: '/task/[id]', params: { id: String(target.id) } });
      } else {
        const model = target.kind === 'task' ? 'project.task' : target.model;
        await Linking.openURL(`${active.origin}/odoo/${model}/${target.id}`);
      }
    },
    [router, active, team],
  );
}
