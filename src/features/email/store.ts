import Storage from 'expo-sqlite/kv-store';
import { onAccountForgotten } from '../../auth/session';

export type EmailDraft = { to: string; cc: string; subject: string; body: string; savedAt: number };

const draftPrefix = (account: string) => `email.draft.${account}.`;
const mailboxKey = (account: string) => `email.mailbox.${account}`;

export function draftTarget(mode: string, mailbox: number | null, message: number | null): string {
  return mode === 'new' ? `new.${mailbox ?? 0}` : `${mode}.${message ?? 0}`;
}

function shapeOf(value: unknown): EmailDraft | null {
  if (!value || typeof value !== 'object') return null;
  const draft = value as Record<string, unknown>;
  const text = (key: string) => (typeof draft[key] === 'string' ? (draft[key] as string) : '');
  if (typeof draft.savedAt !== 'number') return null;
  return { to: text('to'), cc: text('cc'), subject: text('subject'), body: text('body'), savedAt: draft.savedAt };
}

export function readEmailDraft(account: string, target: string): EmailDraft | null {
  const stored = Storage.getItemSync(`${draftPrefix(account)}${target}`);
  if (!stored) return null;
  try {
    return shapeOf(JSON.parse(stored));
  } catch {
    return null;
  }
}

export function writeEmailDraft(account: string, target: string, draft: EmailDraft) {
  Storage.setItemSync(`${draftPrefix(account)}${target}`, JSON.stringify(draft));
}

export function dropEmailDraft(account: string, target: string) {
  Storage.removeItemSync(`${draftPrefix(account)}${target}`);
}

export function chosenMailbox(account: string): number | null {
  const stored = Number(Storage.getItemSync(mailboxKey(account)));
  return Number.isInteger(stored) && stored > 0 ? stored : null;
}

export function chooseMailbox(account: string, id: number) {
  Storage.setItemSync(mailboxKey(account), String(id));
}

onAccountForgotten((account) => {
  for (const key of Storage.getAllKeysSync()) {
    if (key.startsWith(draftPrefix(account)) || key === mailboxKey(account)) Storage.removeItemSync(key);
  }
});
