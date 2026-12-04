import { useCallback, useEffect, useRef, useState } from 'react';
import { invalidate, update, useResource, type Resource } from '../../api/resource';
import { networkOnline, useOnline } from '../../api/network';
import { AppError } from '../../auth/errors';
import { useSession } from '../../auth/session';
import { onRealtimeNotifications, subscribeRealtimeChannel } from '../chat/chat';
import { mayEdit, type FlowDoc } from './model';
import { applyLocal, invert, type Conflict, type Invertible, type Op, type SaveAnswer } from './ops';
import { document as fetchDocument, save } from './api';

export function useFlowDoc(id: number | null): Resource<FlowDoc> {
  return useResource<FlowDoc>(id === null ? null : `flow.doc.${id}`, (account) => (id === null ? Promise.reject(new Error('no_flow')) : fetchDocument(account, id)), 15_000, true);
}

export function useFlowRealtime(id: number | null, refresh: () => Promise<void>, version: number) {
  const accountId = useSession().active?.id ?? null;
  const seen = useRef(version);
  useEffect(() => {
    seen.current = version;
  }, [version]);
  useEffect(() => {
    if (id === null || accountId === null) return undefined;
    const stopChannel = subscribeRealtimeChannel(accountId, `ck.flow/${id}`);
    const stopListener = onRealtimeNotifications((notification) => {
      if (notification.type !== 'flow.changed') return;
      const payload = notification.payload;
      if (payload === null || typeof payload !== 'object') return;
      const raw = payload as { flow_id?: unknown; version?: unknown };
      if (raw.flow_id !== id) return;
      if (typeof raw.version === 'number' && raw.version <= seen.current) return;
      invalidate(`flow.doc.${id}`);
      void refresh();
    });
    return () => {
      stopListener();
      stopChannel();
    };
  }, [id, accountId, refresh]);
}

export function useFlowListRealtime(programme: number | null, refresh: () => Promise<void>) {
  const accountId = useSession().active?.id ?? null;
  useEffect(() => {
    if (programme === null || accountId === null) return undefined;
    const stopChannel = subscribeRealtimeChannel(accountId, `ck.programme/${programme}`);
    const stopListener = onRealtimeNotifications((notification) => {
      if (notification.type !== 'flow.list.changed') return;
      const payload = notification.payload;
      if (payload === null || typeof payload !== 'object') return;
      if ((payload as { programme_id?: unknown }).programme_id !== programme) return;
      void refresh();
    });
    return () => {
      stopListener();
      stopChannel();
    };
  }, [programme, accountId, refresh]);
}

export type Notice = 'offline' | 'locked' | 'stale' | 'conflict' | null;

export type Editor = {
  busy: boolean;
  notice: Notice;
  conflicts: Conflict[];
  undoCount: number;
  redoCount: number;
  apply: (ops: Op[], label: string) => Promise<SaveAnswer | null>;
  undo: () => Promise<void>;
  redo: () => Promise<void>;
  dismiss: () => void;
};

const nothing = { busy: false, notice: null, conflicts: [], undoCount: 0, redoCount: 0, apply: async () => null, undo: async () => undefined, redo: async () => undefined, dismiss: () => undefined } as Editor;

export function useFlowEditor(doc: FlowDoc | null, key: string | null, refresh: () => Promise<void>): Editor {
  const { active } = useSession();
  const online = useOnline();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [counts, setCounts] = useState({ undo: 0, redo: 0 });
  const undone = useRef<Invertible[]>([]);
  const redone = useRef<Invertible[]>([]);
  const latest = useRef(doc);
  useEffect(() => {
    latest.current = doc;
  }, [doc]);

  const settle = useCallback(() => {
    setCounts({ undo: undone.current.length, redo: redone.current.length });
  }, []);

  const apply = useCallback(
    async (ops: Op[], label: string) => {
      const current = latest.current;
      if (!active || !current || !key || ops.length === 0) return null;
      if (!mayEdit(current)) {
        setNotice('locked');
        return null;
      }
      if (!online || !networkOnline()) {
        setNotice('offline');
        return null;
      }
      setBusy(true);
      setNotice(null);
      setConflicts([]);
      update(key, () => applyLocal(current, ops));
      try {
        const answer = await save(active, current.flow.id, current.flow.version, ops);
        if (answer.kind === 'ok') {
          update(key, () => answer.answer.doc);
          undone.current.push(invert(current, ops, answer.answer.applied, label));
          redone.current = [];
          setConflicts(answer.answer.conflicts);
          settle();
          return answer.answer;
        }
        if (answer.kind === 'conflict') {
          update(key, () => answer.answer.doc);
          setConflicts(answer.answer.conflicts);
          setNotice('conflict');
          return null;
        }
        update(key, () => current);
        setNotice(answer.kind === 'locked' ? 'locked' : 'stale');
        if (answer.kind === 'stale') await refresh();
        return null;
      } catch (error) {
        update(key, () => current);
        setNotice(error instanceof AppError && error.code === 'network' ? 'offline' : 'stale');
        return null;
      } finally {
        setBusy(false);
      }
    },
    [active, key, online, refresh, settle],
  );

  const undo = useCallback(async () => {
    const current = latest.current;
    const entry = undone.current[undone.current.length - 1];
    if (!active || !current || !key || !entry || entry.inverse.length === 0) return;
    if (!online || !networkOnline()) {
      setNotice('offline');
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const answer = await save(active, current.flow.id, current.flow.version, entry.inverse);
      if (answer.kind !== 'ok') {
        setNotice(answer.kind === 'conflict' ? 'conflict' : answer.kind === 'locked' ? 'locked' : 'stale');
        if (answer.kind === 'conflict') {
          update(key, () => answer.answer.doc);
          setConflicts(answer.answer.conflicts);
        }
        return;
      }
      update(key, () => answer.answer.doc);
      undone.current.pop();
      redone.current.push(invert(current, entry.inverse, answer.answer.applied, entry.label));
      settle();
    } catch {
      setNotice('offline');
    } finally {
      setBusy(false);
    }
  }, [active, key, online, settle]);

  const redo = useCallback(async () => {
    const current = latest.current;
    const entry = redone.current[redone.current.length - 1];
    if (!active || !current || !key || !entry || entry.inverse.length === 0) return;
    if (!online || !networkOnline()) {
      setNotice('offline');
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const answer = await save(active, current.flow.id, current.flow.version, entry.inverse);
      if (answer.kind !== 'ok') {
        setNotice(answer.kind === 'conflict' ? 'conflict' : answer.kind === 'locked' ? 'locked' : 'stale');
        if (answer.kind === 'conflict') {
          update(key, () => answer.answer.doc);
          setConflicts(answer.answer.conflicts);
        }
        return;
      }
      update(key, () => answer.answer.doc);
      redone.current.pop();
      undone.current.push(invert(current, entry.inverse, answer.answer.applied, entry.label));
      settle();
    } catch {
      setNotice('offline');
    } finally {
      setBusy(false);
    }
  }, [active, key, online, settle]);

  const dismiss = useCallback(() => {
    setNotice(null);
    setConflicts([]);
  }, []);

  if (!doc || !key) return nothing;
  return { busy, notice, conflicts, undoCount: counts.undo, redoCount: counts.redo, apply, undo, redo, dismiss };
}
