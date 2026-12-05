import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

export type RecordingQuality = 'saver' | 'standard' | 'high';

export const recordingQualities: readonly RecordingQuality[] = ['saver', 'standard', 'high'];

export const qualityBitRate: Record<RecordingQuality, number> = { saver: 32_000, standard: 64_000, high: 128_000 };

function preference<T>(key: string, read: (stored: string | null) => T, write: (value: T) => string) {
  let value = read(Storage.getItemSync(key));
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (next: T) => {
      if (next === value) return;
      value = next;
      Storage.setItemSync(key, write(next));
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

const wifiOnly = preference(
  'mom.uploadWifiOnly',
  (stored) => stored === '1',
  (value) => (value ? '1' : '0'),
);

const quality = preference<RecordingQuality>(
  'mom.recordingQuality',
  (stored) => recordingQualities.find((candidate) => candidate === stored) ?? 'standard',
  (value) => value,
);

export const uploadWifiOnly = wifiOnly.get;
export const setUploadWifiOnly = wifiOnly.set;
export const onUploadWifiOnlyChange = wifiOnly.subscribe;

export function useUploadWifiOnly(): boolean {
  return useSyncExternalStore(wifiOnly.subscribe, wifiOnly.get, wifiOnly.get);
}

export const recordingQuality = quality.get;
export const setRecordingQuality = quality.set;

export function useRecordingQuality(): RecordingQuality {
  return useSyncExternalStore(quality.subscribe, quality.get, quality.get);
}
