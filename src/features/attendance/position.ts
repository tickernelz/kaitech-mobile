import * as Location from 'expo-location';
import { allowLocation, locationOn } from '../chat/places';
import { utcStamp, type Position } from './api';

export type Fix = { kind: 'fix'; position: Position } | { kind: 'denied' } | { kind: 'off' } | { kind: 'failed' };

const fixDeadlineMs = 20_000;

export function positionOf(found: Location.LocationObject): Position {
  return {
    latitude: found.coords.latitude,
    longitude: found.coords.longitude,
    accuracy: Math.max(0, found.coords.accuracy ?? 0),
    mocked: found.mocked === true,
    fixedAt: utcStamp(found.timestamp),
  };
}

export async function permitted(): Promise<boolean> {
  return (await Location.getForegroundPermissionsAsync().catch(() => null))?.granted === true;
}

export async function readFix(ask: boolean): Promise<Fix> {
  if (!(ask ? await allowLocation() : await permitted())) return { kind: 'denied' };
  if (!(await locationOn())) return { kind: 'off' };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), fixDeadlineMs);
  });
  try {
    const found = await Promise.race([Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }).catch(() => null), late]);
    return found ? { kind: 'fix', position: positionOf(found) } : { kind: 'failed' };
  } finally {
    clearTimeout(timer);
  }
}
