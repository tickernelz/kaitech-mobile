import * as SecureStore from 'expo-secure-store';
import { getSession, hash, onAccountForgotten } from './session';

const secure = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

function trustKey(origin: string, login: string): string {
  return `trust.${hash(`${origin}|${login.trim().toLowerCase()}`)}`;
}

export async function readTrust(origin: string, login: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(trustKey(origin, login), secure);
  } catch {
    return null;
  }
}

export function saveTrust(origin: string, login: string, token: string): Promise<void> {
  return SecureStore.setItemAsync(trustKey(origin, login), token, secure);
}

export function forgetTrust(origin: string, login: string): Promise<void> {
  return SecureStore.deleteItemAsync(trustKey(origin, login), secure);
}

onAccountForgotten((id) => {
  const account = getSession().accounts.find((candidate) => candidate.id === id);
  if (account) void forgetTrust(account.origin, account.login).catch(() => undefined);
});
