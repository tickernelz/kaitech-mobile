import { callNative, onCallAction, type RoomOpen } from '../../call/native';

export type RoomAction = 'leave' | 'timeout';

const reopenListeners = new Set<(slug: string) => void>();

export function holdRoomPresence(slug: string, name: string, account: string, origin: string): () => void {
  const native = callNative();
  if (!native) return () => undefined;
  void native.startRoom(slug, name, account, origin).catch(() => false);
  return () => void native.stopRoom().catch(() => false);
}

export function onRoomAction(listener: (action: RoomAction, slug: string) => void): () => void {
  return onCallAction((action) => {
    if (action.type !== 'room' || (action.action !== 'leave' && action.action !== 'timeout')) return;
    listener(action.action, action.slug ?? '');
  });
}

export function onRoomOpenAction(listener: () => void): () => void {
  return onCallAction((action) => {
    if (action.type === 'room' && action.action === 'open') listener();
  });
}

export function takeRoomOpen(): Promise<RoomOpen | null> {
  return callNative()?.takeRoomOpen().catch(() => null) ?? Promise.resolve(null);
}

export function reopenRoom(slug: string) {
  reopenListeners.forEach((listener) => listener(slug));
}

export function onReopenRoom(listener: (slug: string) => void): () => void {
  reopenListeners.add(listener);
  return () => {
    reopenListeners.delete(listener);
  };
}
