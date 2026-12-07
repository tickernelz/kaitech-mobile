import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { invalidate, useResource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { radius, space, stroke, useTheme } from '../../theme';
import { Chip, StateView, useErrorText } from '../../ui/Blocks';
import { Button } from '../../ui/Button';
import { confirm, inform } from '../../ui/dialog';
import { haptic } from '../../ui/haptic';
import { Icon } from '../../ui/icons';
import { useBottomInset } from '../../ui/insets';
import { Pressable } from '../../ui/Pressable';
import { PushHeader } from '../../ui/PushHeader';
import { Refresh } from '../../ui/Refresh';
import { Text } from '../../ui/Text';
import { showNotice } from '../../ui/undo';
import { employeeMissing } from '../attendance/api';
import { amount, span } from '../attendance/format';
import { rowStyles } from '../attendance/parts';
import { cancelLeave, readRequests, requestsPath, type Leave, type LeavePage, type LeaveState } from './api';

export const stateChip: Record<LeaveState, { tone: 'warn' | 'ok' | 'danger' | 'neutral'; key: string }> = {
  pending: { tone: 'warn', key: 'leave.state.pending' },
  second_approval: { tone: 'warn', key: 'leave.state.second_approval' },
  approved: { tone: 'ok', key: 'leave.state.approved' },
  refused: { tone: 'danger', key: 'leave.state.refused' },
  cancelled: { tone: 'neutral', key: 'leave.state.cancelled' },
};

export function RequestsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { active } = useSession();
  const router = useRouter();
  const errorText = useErrorText();
  const bottom = useBottomInset(space.lg);
  const page = useResource<LeavePage>(requestsPath, (account) => readRequests(account), 30_000);
  const [more, setMore] = useState<{ leaves: Leave[]; next: number | null; from: LeavePage } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const extra = more && more.from === page.data ? more : null;
  const leaves = [...(page.data?.leaves ?? []), ...(extra?.leaves ?? [])];
  const next = extra ? extra.next : (page.data?.next ?? null);

  const loadMore = async () => {
    if (!active || !page.data || next === null || loadingMore) return;
    setLoadingMore(true);
    try {
      const found = await readRequests(active, next);
      setMore({ leaves: [...(extra?.leaves ?? []), ...found.leaves], next: found.next, from: page.data });
    } catch {
      setMore((now) => now);
    } finally {
      setLoadingMore(false);
    }
  };

  const cancel = async (leave: Leave) => {
    if (!active) return;
    const go = await confirm({
      title: t('leave.cancelTitle'),
      body: t('leave.cancelBody', { name: leave.type.name }),
      confirm: t('leave.cancel'),
      cancel: t('leave.keep'),
      danger: true,
      testID: 'leave-cancel-dialog',
    });
    if (!go) return;
    try {
      await cancelLeave(active, leave.id);
      invalidate(`${active.id}:leave.types`);
      haptic.send();
      showNotice(t('leave.cancelled'));
    } catch (error) {
      haptic.error();
      await inform({ title: t('leave.cancelFailed'), body: errorText(error), testID: 'leave-cancel-failed' });
    } finally {
      void page.refresh();
    }
  };

  return (
    <SafeAreaView edges={['left', 'right']} style={[rowStyles.fill, { backgroundColor: colors.canvas }]} testID="leave-requests-screen">
      <PushHeader title={t('leave.requests')} fallback="/leave" />
      <FlatList
        data={leaves}
        keyExtractor={(leave) => String(leave.id)}
        renderItem={({ item, index }) => <LeaveRow leave={item} first={index === 0} last={index === leaves.length - 1} onCancel={() => void cancel(item)} />}
        onEndReached={() => void loadMore()}
        onEndReachedThreshold={0.5}
        ListEmptyComponent={
          page.data ? (
            <View style={styles.empty}>
              <StateView empty={{ title: t('leave.noRequests'), body: t('leave.noRequestsBody'), icon: 'vacation' }} testID="leave-requests" />
              <Button kind="secondary" label={t('leave.title')} onPress={() => router.replace('/leave')} testID="leave-requests-new" />
            </View>
          ) : employeeMissing(page.error) ? (
            <StateView empty={{ title: t('discovery.errors.employee_missing'), icon: 'vacation' }} testID="leave-requests" />
          ) : (
            <StateView loading={page.error === undefined} error={page.error} onRetry={() => void page.refresh()} testID="leave-requests" />
          )
        }
        contentContainerStyle={[styles.list, { paddingBottom: bottom }]}
        refreshControl={<Refresh onRefresh={page.refresh} />}
        showsVerticalScrollIndicator={false}
        testID="leave-requests-list"
      />
    </SafeAreaView>
  );
}

function LeaveRow({ leave, first, last, onCancel }: { leave: Leave; first: boolean; last: boolean; onCancel: () => void }) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const { colors } = useTheme();
  const chip = stateChip[leave.state];
  const detail = [span(leave.dateFrom, leave.dateTo, locale), t('leave.dayCount', { count: leave.days, days: amount(leave.days, locale) }), leave.substitute ? t('leave.coveredBy', { name: leave.substitute.name }) : null].filter(Boolean).join(' · ');
  const shape = [styles.row, { backgroundColor: colors.surface, borderColor: colors.line }, first && styles.firstRow, last && styles.lastRow];
  const body = (
    <>
      <View style={[styles.tile, { backgroundColor: colors.okBand }]}>
        <Icon name="vacation" size={22} color={colors.okInk} />
      </View>
      <View style={styles.text}>
        <Text variant="row" numberOfLines={2}>
          {leave.type.name}
        </Text>
        <Text variant="footnote" tone="inkSoft" numberOfLines={2}>
          {detail}
        </Text>
        {leave.refuseReason ? (
          <Text variant="footnote" tone="dangerInk" numberOfLines={3}>
            {leave.refuseReason}
          </Text>
        ) : null}
        <View style={styles.chips}>
          <Chip label={t(chip.key as 'leave.state.pending')} tone={chip.tone} />
        </View>
      </View>
    </>
  );
  return (
    <View>
      {first ? null : <View style={[styles.rule, { backgroundColor: colors.line }]} />}
      {leave.canCancel ? (
        <Pressable accessibilityRole="button" accessibilityHint={t('leave.cancelHint')} onPress={onCancel} style={({ pressed }) => [...shape, pressed && { backgroundColor: colors.surface2 }]} testID={`leave-request-${leave.id}`}>
          {body}
        </Pressable>
      ) : (
        <View style={shape} accessible testID={`leave-request-${leave.id}`}>
          {body}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: space.lg, paddingTop: space.lg, width: '100%', maxWidth: 560, alignSelf: 'center' },
  empty: { gap: space.lg, alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, padding: space.md, minHeight: 64, borderLeftWidth: stroke.thin, borderRightWidth: stroke.thin },
  firstRow: { borderTopWidth: stroke.thin, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  lastRow: { borderBottomWidth: stroke.thin, borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card },
  rule: { position: 'absolute', top: 0, left: 64, right: stroke.thin, height: stroke.thin, zIndex: 1 },
  tile: { width: 40, height: 40, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: space.xs },
  chips: { flexDirection: 'row' },
});
