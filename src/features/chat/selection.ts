import { useSyncExternalStore } from 'react';
import { getChat, subscribeChat } from './chat';

let chosen: { account: string | null; id: number | null; focus: number | null } = { account: null, id: null, focus: null };
const listeners = new Set<() => void>();

export function selectChannel(id: number | null, message: number | null = null) {
  const account = getChat().accountId;
  if (chosen.account === account && chosen.id === id && chosen.focus === message) return;
  chosen = { account, id, focus: message };
  listeners.forEach((listener) => listener());
}

export function selectedChannel(): number | null {
  return chosen.account === getChat().accountId ? chosen.id : null;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const stop = subscribeChat(listener);
  return () => {
    listeners.delete(listener);
    stop();
  };
}

export function useSelectedChannel(): number | null {
  return useSyncExternalStore(subscribe, selectedChannel);
}

export function focusedMessage(): number | null {
  return chosen.account === getChat().accountId ? chosen.focus : null;
}
