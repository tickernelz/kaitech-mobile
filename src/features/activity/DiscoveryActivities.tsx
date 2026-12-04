import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, View } from 'react-native';
import { Pressable } from '../../ui/Pressable';
import { update, type Resource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { useFormatters } from '../../i18n';
import { useCapsulePadding } from '../../layout/capsuleRoom';
import { useTabBarSpace } from '../../layout/tabBar';
import { readableWidth } from '../../layout/windowClass';
import { radius, space, stroke, useTheme } from '../../theme';
import { useArrival } from '../../theme/motion';
import { Appear } from '../../ui/Appear';
import { ChipGroup, ChipRow, ChipSeparator, FilterChip } from '../../ui/Chips';
import { ToggleRow } from '../../ui/List';
import { Refresh } from '../../ui/Refresh';
import { RowActions } from '../../ui/RowActions';
import { textActions } from '../../ui/textActions';
import { Text } from '../../ui/Text';
import { Icon, type IconName } from '../../ui/icons';
import { setDailyBriefing, type Briefing, type BriefingItem } from '../discovery/api';
import { parseServerDate } from '../discovery/dates';
import { openConversation, rememberProgramme } from '../discovery/store';
import { StateView, useErrorText } from '../../ui/Blocks';
import { offersDaily } from './rules';

type Filter = 'waiting' | 'all';

const filters: Filter[] = ['waiting', 'all'];

const waitingKinds = new Set(['card', 'coworker_asks', 'answer', 'chase']);

const iconOf: Record<string, IconName> = { card: 'decision', coworker_asks: 'sparkle', answer: 'chat', chase: 'history', agenda: 'bulb' };

export function activityKindKey(kind: string): string {
  return ['card', 'coworker_asks', 'answer', 'chase', 'agenda'].includes(kind) ? `activity.kind.${kind}` : 'activity.kind.other';
}

export function DiscoveryActivities({
  items,
  sources,
}: {
  items: Resource<Briefing>;
  sources?: ReactNode;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const tabSpace = useTabBarSpace();
  const listBottom = useCapsulePadding(space.lg + tabSpace);
  const router = useRouter();
  const { date } = useFormatters();
  const { active } = useSession();
  const errorText = useErrorText();
  const [filter, setFilter] = useState<Filter>('waiting');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const shown = (items.data?.items ?? []).filter((item) => filter === 'all' || waitingKinds.has(item.kind));
  const daily = items.data ? offersDaily(items.data.daily) : null;
  const arrive = useArrival(!items.data);

  const open = (item: BriefingItem) => {
    if (!active) return;
    rememberProgramme(active.id, item.engagement_id);
    if (item.kind === 'card' && item.packet_id) {
      router.push({
        pathname: '/program/card/[id]',
        params: {
          id: String(item.packet_id),
          programme: String(item.engagement_id),
          ...(item.conversation_id ? { conversation: String(item.conversation_id) } : {}),
        },
      });
    } else if (item.conversation_id) {
      openConversation(active.id, item.engagement_id, item.conversation_id);
      router.push({ pathname: '/program/[id]/coworker', params: { id: String(item.engagement_id), conversation: String(item.conversation_id) } });
    } else {
      router.push({ pathname: '/program/[id]/coworker', params: { id: String(item.engagement_id), prefill: t('activity.askAbout', { headline: item.headline }) } });
    }
  };

  const toggleDaily = async (on: boolean) => {
    if (!active || !items.key || saving) return;
    setSaving(true);
    setFailed(null);
    try {
      const next = await setDailyBriefing(active, on);
      update<Briefing | undefined>(items.key, (current) => (current ? { ...current, daily: next } : current));
    } catch (error) {
      setFailed(errorText(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FlatList
      data={shown}
      keyExtractor={(item, index) => `${item.kind}-${item.packet_id ?? item.conversation_id ?? item.engagement_id}-${index}`}
      contentContainerStyle={[styles.list, { paddingBottom: listBottom }]}
      refreshControl={<Refresh onRefresh={items.refresh} />}
      showsVerticalScrollIndicator={false}
      ListHeaderComponent={
        <View style={styles.head}>
          <ChipRow inset={space.lg} testID="activity-filter">
            {sources ? (
              <>
                <ChipGroup testID="activity-sources">{sources}</ChipGroup>
                <ChipSeparator />
              </>
            ) : null}
            <ChipGroup testID="activity-filters">
              {filters.map((key) => (
                <FilterChip key={key} label={t(`activity.${key}`)} selected={key === filter} onPress={() => setFilter(key)} testID={`activity-filter-${key}`} />
              ))}
            </ChipGroup>
          </ChipRow>
        </View>
      }
      renderItem={({ item, index }) => {
        const since = parseServerDate(item.since);
        return (
          <Appear animate={arrive}>
          <RowActions
            title={item.headline}
            subtitle={item.engagement}
            actions={[
              { key: 'open', icon: 'forward', label: t('row.open'), onPress: () => open(item) },
              {
                key: 'programme',
                icon: 'compass',
                label: t('activity.rows.programme'),
                short: t('activity.rows.programmeShort'),
                onPress: () => {
                  if (!active) return;
                  rememberProgramme(active.id, item.engagement_id);
                  router.navigate('/discovery');
                },
              },
              ...textActions(t, `${item.headline}\n${item.engagement}`),
            ]}
            start={['programme']}
            end={['copy', 'more']}
            testID={`activity-${item.kind}-${index}`}>
            {(bind) => (
              <Pressable
                {...bind}
                accessibilityRole="button"
                accessibilityLabel={[t(activityKindKey(item.kind) as never), item.headline, item.engagement, since ? date(since) : ''].filter(Boolean).join(', ')}
                onPress={() => open(item)}
                testID={`activity-${item.kind}-${index}`}
                style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.surface2 : colors.surface, borderColor: colors.line }]}>
                <View style={[styles.icon, { backgroundColor: item.kind === 'card' ? colors.warnBand : colors.surface2 }]}>
                  <Icon name={iconOf[item.kind] ?? 'bulb'} size={20} color={item.kind === 'card' ? colors.warnInk : colors.selectInk} />
                </View>
                <View style={styles.fill}>
                  <Text variant="callout">{item.headline}</Text>
                  <Text variant="footnote" tone="inkFaint" numberOfLines={1}>
                    {since ? `${item.engagement} · ${date(since)}` : item.engagement}
                  </Text>
                </View>
                <Icon name="forward" size={20} color={colors.inkFaint} />
              </Pressable>
            )}
          </RowActions>
          </Appear>
        );
      }}
      ListEmptyComponent={
        <StateView
          loading={items.loading}
          error={items.error}
          empty={{ title: t('activity.noneTitle'), icon: 'bell' }}
          onRetry={() => void items.refresh()}
          testID="activity"
        />
      }
      ListFooterComponent={
        daily ? (
          <View style={[styles.daily, { borderColor: colors.line }]} testID="activity-daily">
            {daily === 'toggle' ? (
              <ToggleRow
                title={t('activity.daily', { channel: items.data?.daily.channel })}
                value={!!items.data?.daily.on}
                onChange={(on) => void toggleDaily(on)}
                disabled={saving}
                testID="activity-daily-toggle"
              />
            ) : (
              <Text variant="footnote" tone="inkSoft" testID="activity-daily-hint">
                {t('activity.dailyNeedsLink', { channel: items.data?.daily.channel })}
              </Text>
            )}
            {failed ? (
              <Text variant="footnote" tone="dangerInk" accessibilityLiveRegion="polite">
                {failed}
              </Text>
            ) : null}
          </View>
        ) : undefined
      }
    />
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingHorizontal: space.lg, paddingTop: space.sm, gap: space.sm, width: '100%', maxWidth: readableWidth, alignSelf: 'center', flexGrow: 1 },
  head: { gap: space.md, paddingBottom: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.card, borderWidth: stroke.thin, minHeight: 60 },
  icon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  daily: { marginTop: space.md, padding: space.md, gap: space.xs, borderRadius: radius.card, borderWidth: stroke.thin },
});
