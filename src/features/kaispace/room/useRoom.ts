import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSharedValue } from 'react-native-reanimated';
import type { Account } from '../../../auth/oauth';
import { showNotice } from '../../../ui/undo';
import { useReduceMotion } from '../../../theme/reduceMotion';
import { kaispaceCode } from '../errors';
import { kaispaceRequest, kaispaceSession } from '../session';
import { RoomConnection, type Ack, type RoomNotice } from './connection';
import { exitPoint, playerFrom, record, zoneAt, type Direction, type Player, type Zone } from './model';
import { Motion } from './motion';
import { initialRoom, roomReducer, type RoomEvent, type RoomView, type Toggle } from './state';

export const confirmStopMs = 800;
export const rosterFlushMs = 1_000;

export function avatarOf(me: unknown, name: string): Record<string, unknown> {
  const config = record(record(record(me)?.user)?.avatarConfig);
  return config ?? { bodyShape: 'circle', accessory: 'none', expression: 'neutral', name, statusTag: '' };
}

function useNotices() {
  const { t } = useTranslation();
  return useCallback(
    (notice: RoomNotice) => {
      if (notice.kind === 'hand') showNotice(t('kaispace.room.handAlert', { name: notice.name || t('kaispace.room.someone') }));
      else if (notice.kind === 'release') showNotice(t(notice.allowed ? 'kaispace.room.releaseAllowed' : 'kaispace.room.releaseRefused', { name: notice.by || t('kaispace.room.admin') }));
      else if (notice.kind === 'zoneEnded') showNotice(t('kaispace.room.zoneEnded', { zone: notice.name || t('kaispace.room.unnamedZone') }));
      else if (notice.kind === 'pulled') showNotice(t('kaispace.room.pulled', { name: notice.by || t('kaispace.room.admin') }));
      else if (notice.kind === 'muted') showNotice(t('kaispace.room.forceMuted', { name: notice.by || t('kaispace.room.admin') }));
      else showNotice(t(`kaispace.room.zoneDenied.${notice.reason}` as never, { defaultValue: t('kaispace.room.zoneDenied.locked') }) as string);
    },
    [t],
  );
}

export function useRoom(account: Account | null, slug: string) {
  const { t } = useTranslation();
  const [view, dispatch] = useReducer(roomReducer, initialRoom);
  const [attempt, setAttempt] = useState(0);
  const connection = useRef<RoomConnection | null>(null);
  const token = useRef<string | undefined>(undefined);
  const fresh = useRef(false);
  const renewed = useRef(false);
  const takingBack = useRef(false);
  const zone = useRef<string | null>(null);
  const latest = useRef<RoomView>(view);
  const confirm = useRef<{ timer: ReturnType<typeof setTimeout>; n: number } | null>(null);
  const pending = useRef<RoomEvent[]>([]);
  const selfId = useRef<string | null>(null);
  const [motion] = useState(() => new Motion());
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const facing = useSharedValue<Direction>('down');
  const walking = useSharedValue(false);
  const notify = useNotices();
  const still = useReduceMotion();
  useEffect(() => {
    motion.setStill(still);
  }, [motion, still]);
  useLayoutEffect(() => {
    latest.current = view;
  });

  const restart = useCallback((renew: boolean) => {
    fresh.current = renew;
    setAttempt((count) => count + 1);
  }, []);

  const follow = useCallback(
    (event: RoomEvent) => {
      if (event.type === 'connected') selfId.current = event.selfId;
      if (!('payload' in event)) return;
      const raw = record(event.payload);
      if (event.type === 'state') {
        const players = (Array.isArray(raw?.players) ? raw.players : []).map(playerFrom).filter((player): player is Player => player !== null);
        motion.reset(players.filter((player) => player.id !== selfId.current));
      } else if (event.type === 'joined') motion.landed(event.payload, false);
      else if (event.type === 'left') motion.forget(typeof event.payload === 'string' ? event.payload : String(raw?.id ?? ''));
      else if ((event.type === 'stopped' || event.type === 'teleported') && raw?.id !== selfId.current) motion.landed(event.payload, event.type === 'stopped');
    },
    [motion],
  );

  const flush = useCallback(() => {
    if (flushTimer.current) clearTimeout(flushTimer.current);
    flushTimer.current = null;
    const events = pending.current;
    if (events.length === 0) return;
    pending.current = [];
    dispatch({ type: 'batch', events });
  }, []);

  const onEvent = useCallback(
    (event: RoomEvent) => {
      if (event.type === 'moved') {
        if (record(event.payload)?.id !== selfId.current) motion.moved(event.payload);
        pending.current.push(event);
        if (!flushTimer.current) flushTimer.current = setTimeout(flush, rosterFlushMs);
        return;
      }
      flush();
      follow(event);
      if (event.type === 'failed' && event.reason === 'invalid_token' && !renewed.current) {
        renewed.current = true;
        restart(true);
        return;
      }
      if (event.type === 'takenOver' && event.superseded && takingBack.current) {
        takingBack.current = false;
        restart(true);
        return;
      }
      if (event.type === 'connected') zone.current = null;
      if (event.type === 'state') {
        takingBack.current = false;
        renewed.current = false;
      }
      dispatch(event);
    },
    [restart, flush, follow, motion],
  );

  const syncZone = useCallback((px: number, py: number) => {
    const map = latest.current.map;
    const link = connection.current;
    if (!map || !link || latest.current.status !== 'joined') return;
    const next = zoneAt(map.zones, px, py)?.id ?? null;
    if (next === zone.current) return;
    if (zone.current) link.zoneExit(zone.current);
    if (next) link.zoneEnter(next);
    zone.current = next;
    dispatch({ type: 'zone', id: next });
  }, []);

  const onNotice = useCallback(
    (notice: RoomNotice) => {
      const link = connection.current;
      if (notice.kind === 'zoneEnded' && notice.nudge && link) {
        const target = latest.current.map?.zones.find((item) => item.id === notice.zoneId);
        const out = target && latest.current.map ? exitPoint(latest.current.map, target, x.get(), y.get()) : null;
        if (out) link.teleportTo(out.x, out.y, facing.get());
        else if (zone.current === notice.zoneId) {
          link.zoneExit(notice.zoneId);
          zone.current = null;
          dispatch({ type: 'zone', id: null });
        }
      }
      if (notice.kind === 'muted' && link) {
        link.mic(true);
        dispatch({ type: 'toggled', toggle: 'micMuted', value: true });
      }
      notify(notice);
    },
    [notify, x, y, facing],
  );

  useEffect(() => {
    if (!account || !slug) return;
    let cancelled = false;
    let current: RoomConnection | null = null;
    dispatch({ type: 'connecting' });
    zone.current = null;
    void (async () => {
      try {
        const session = await kaispaceSession(account, fresh.current ? token.current : undefined);
        fresh.current = false;
        const me = await kaispaceRequest<unknown>(account, '/api/auth/me').catch(() => null);
        if (cancelled) return;
        token.current = session.token;
        current = new RoomConnection(
          { baseUrl: session.baseUrl, token: session.token, slug, name: session.user.displayName, userId: session.user.id, avatar: avatarOf(me, session.user.displayName) },
          onEvent,
          onNotice,
        );
        connection.current = current;
        current.start();
      } catch (error) {
        if (!cancelled) dispatch({ type: 'failed', reason: kaispaceCode(error) ?? 'unknown' });
      }
    })();
    return () => {
      cancelled = true;
      if (confirm.current) clearTimeout(confirm.current.timer);
      confirm.current = null;
      if (flushTimer.current) clearTimeout(flushTimer.current);
      flushTimer.current = null;
      pending.current = [];
      motion.stop();
      current?.close();
      if (connection.current === current) connection.current = null;
    };
  }, [account, slug, attempt, onEvent, onNotice, motion]);

  const correction = view.correction;
  useEffect(() => {
    if (!correction) return;
    if (confirm.current && confirm.current.n < correction.n) {
      clearTimeout(confirm.current.timer);
      confirm.current = null;
    }
    if (correction.teleport || !walking.get()) {
      x.set(correction.x);
      y.set(correction.y);
      facing.set(correction.direction);
      syncZone(correction.x, correction.y);
    }
  }, [correction, x, y, facing, walking, syncZone]);

  const joined = view.status === 'joined';
  useEffect(() => {
    if (joined) syncZone(x.get(), y.get());
  }, [joined, x, y, syncZone]);

  const move = useCallback(
    (px: number, py: number, direction: Direction) => {
      connection.current?.move(px, py, direction);
      syncZone(px, py);
    },
    [syncZone],
  );

  const stop = useCallback(
    (px: number, py: number, direction: Direction) => {
      const link = connection.current;
      if (!link) return;
      link.stop(px, py, direction);
      dispatch({ type: 'walked', x: px, y: py, direction });
      syncZone(px, py);
      if (confirm.current) clearTimeout(confirm.current.timer);
      const n = latest.current.correction?.n ?? 0;
      confirm.current = {
        n,
        timer: setTimeout(() => {
          confirm.current = null;
          if (!walking.get()) connection.current?.teleportTo(x.get(), y.get(), direction);
        }, confirmStopMs),
      };
    },
    [syncZone, walking, x, y],
  );

  const refusal = useCallback((ack: Ack) => t(`kaispace.room.refused.${ack.reason ?? 'error'}` as never, { defaultValue: t('kaispace.room.refused.error') }) as string, [t]);

  const teleport = useCallback(
    async (target: Zone) => {
      const link = connection.current;
      if (!link) return;
      const ack = await link.teleportToZone(target.id, facing.get());
      if (!ack.ok) showNotice(refusal(ack));
    },
    [refusal, facing],
  );

  const toggle = useCallback((which: Toggle) => {
    const link = connection.current;
    const self = latest.current.selfId ? latest.current.players[latest.current.selfId] : undefined;
    if (!link || !self) return;
    const value = !self[which];
    if (which === 'hand') link.hand(value);
    else if (which === 'micMuted') link.mic(value);
    else link.camera(value);
    dispatch({ type: 'toggled', toggle: which, value });
  }, []);

  const requestRelease = useCallback(async () => {
    const link = connection.current;
    if (!link) return;
    const ack = await link.requestRelease();
    showNotice(ack.ok ? t('kaispace.room.releaseAsked') : refusal(ack));
  }, [refusal, t]);

  const cancelRelease = useCallback(() => connection.current?.cancelRelease(), []);

  const retry = useCallback(() => {
    renewed.current = false;
    restart(false);
  }, [restart]);

  const takeBack = useCallback(() => {
    renewed.current = false;
    takingBack.current = true;
    restart(false);
  }, [restart]);

  return { view, here: view.here, motion, x, y, facing, walking, move, stop, teleport, toggle, requestRelease, cancelRelease, retry, takeBack };
}
