import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { bearerHeaders } from '../../api/odoo';
import { useResource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { useLanguage } from '../../i18n';
import { intlLocale } from '../../i18n/language';
import { showNotice } from '../../ui/undo';
import { deviceZone } from '../calendar/time';
import { readRows, rowsPath, type Column, type Row, type RowQuery, type Value } from './api';
import { cellText } from './format';

export function useRowPages(table: number, query: RowQuery, enabled = true) {
  const { t } = useTranslation();
  const { active } = useSession();
  const path = enabled ? rowsPath(table, query) : null;
  const page = useResource(path, (account) => readRows(account, table, query));
  const [more, setMore] = useState<{ key: string; rows: Row[]; next: string | null } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const pageKey = page.key;
  const extra = pageKey && more?.key === pageKey ? more : null;
  const rows = useMemo(() => {
    const seen = new Set<number>();
    return [...(page.data?.rows ?? []), ...(extra?.rows ?? [])].filter((row) => !seen.has(row.id) && !!seen.add(row.id));
  }, [page.data, extra]);
  const next = extra ? extra.next : (page.data?.next ?? null);
  const loadMore = useCallback(async () => {
    if (!active || !pageKey || next === null || loadingMore) return;
    setLoadingMore(true);
    try {
      const answer = await readRows(active, table, { ...query, cursor: next });
      setMore({ key: pageKey, rows: [...(extra?.rows ?? []), ...answer.rows], next: answer.next });
    } catch {
      showNotice(t('tables.moreFailed'));
    } finally {
      setLoadingMore(false);
    }
  }, [active, pageKey, next, loadingMore, table, query, extra, t]);
  const refresh = useCallback(async () => {
    setMore(null);
    await page.refresh();
  }, [page]);
  return { page, rows, total: page.data?.total ?? 0, hasMore: next !== null, loadMore, loadingMore, refresh };
}

export function useBearerHeaders(): Record<string, string> | null {
  const { active } = useSession();
  const [held, setHeld] = useState<{ id: string; headers: Record<string, string> } | null>(null);
  useEffect(() => {
    if (!active) return;
    let live = true;
    bearerHeaders(active).then(
      (headers) => {
        if (live) setHeld({ id: active.id, headers });
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [active]);
  return active && held?.id === active.id ? held.headers : null;
}

export function useCellText() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const locale = intlLocale(language);
  return useCallback((column: Column, value: Value | undefined) => cellText(column, value, locale, deviceZone(), { yes: t('tables.yes'), no: t('tables.no') }), [locale, t]);
}
