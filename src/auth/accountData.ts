import { Directory, Paths } from 'expo-file-system';
import Storage from 'expo-sqlite/kv-store';

export const wallpaperFolder = 'wallpapers';
export const tableExportFolder = 'kt-export';

export function voiceDraftFolder(accountId: string): Directory {
  return new Directory(Paths.document, 'chat-voice-draft', encodeURIComponent(accountId));
}

export function wallpaperPrefix(accountId: string): string {
  return `${accountId}-`;
}

function attempt(step: () => void) {
  try {
    step();
  } catch {
    return;
  }
}

export function forgetAccountData(accountId: string) {
  for (const key of Storage.getAllKeysSync()) if (key.split(/[.:|]/).includes(accountId)) Storage.removeItemSync(key);
  attempt(() => {
    const folder = voiceDraftFolder(accountId);
    if (folder.exists) folder.delete();
  });
  attempt(() => {
    const folder = new Directory(Paths.cache, tableExportFolder);
    if (folder.exists) folder.delete();
  });
  attempt(() => {
    const folder = new Directory(Paths.document, wallpaperFolder);
    if (!folder.exists) return;
    for (const entry of folder.list()) if (entry.name.startsWith(wallpaperPrefix(accountId))) entry.delete();
  });
}
