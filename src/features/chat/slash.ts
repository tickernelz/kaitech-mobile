import type { IconName } from '../../ui/icons';
import { hasFeature, type ChatFeatures } from './features';
import { isRemoved } from './odoo';
import type { Message } from './types';

export type SlashKey = 'task' | 'doc' | 'base' | 'absen' | 'poll' | 'location' | 'urgent' | 'quick';

export type SlashCommand = { key: SlashKey; command: string; icon: IconName; label: string };

const icons: Record<SlashKey, IconName> = { task: 'task', doc: 'doc', base: 'table', absen: 'clock', poll: 'poll', location: 'location', urgent: 'alert', quick: 'reply' };

const typed = /^\/(\S{0,24})$/;

export function slashQuery(text: string): string | null {
  const found = typed.exec(text);
  return found ? found[1].toLowerCase() : null;
}

export function taskTarget(messages: Message[]): Message | null {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.type === 'comment' && !isRemoved(message)) return message;
  }
  return null;
}

export type SlashContext = { features: ChatFeatures; team: boolean; editing: boolean; urgent: boolean; canTask: boolean; attendance?: boolean };

export function slashKeys({ features, team, editing, urgent, canTask, attendance = false }: SlashContext): SlashKey[] {
  if (editing) return [];
  const keys: SlashKey[] = [];
  if (canTask) keys.push('task');
  if (team) keys.push('doc', 'base');
  if (team && attendance) keys.push('absen');
  keys.push('poll', 'location');
  if (team && hasFeature(features, 'urgent') && !urgent && (features.urgentLeft === null || features.urgentLeft > 0)) keys.push('urgent');
  if (team) keys.push('quick');
  return keys;
}

export function slashCommands(keys: SlashKey[], label: (key: SlashKey) => string): SlashCommand[] {
  return keys.map((key) => ({ key, command: `/${key}`, icon: icons[key], label: label(key) }));
}

export function slashMatches(commands: SlashCommand[], query: string): SlashCommand[] {
  if (!query) return commands;
  return commands.filter(
    (item) => item.key.startsWith(query) || item.label.toLowerCase().split(/\s+/).some((word) => word.startsWith(query)),
  );
}
