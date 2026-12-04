import { useRouter } from 'expo-router';
import * as Linking from 'expo-linking';
import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { SectionList, StyleSheet, View } from 'react-native';
import { Pressable } from '../../ui/Pressable';
import type { Resource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { useCapsulePadding } from '../../layout/capsuleRoom';
import { useTabBarSpace } from '../../layout/tabBar';
import { readableWidth, useWindowClass } from '../../layout/windowClass';
import { radius, space, stroke, useTheme } from '../../theme';
import { useArrival } from '../../theme/motion';
import { Appear } from '../../ui/Appear';
import { ChipGroup, ChipRow, ChipSeparator, FilterChip } from '../../ui/Chips';
import { fabClearance } from '../../ui/fabSpace';
import { Refresh } from '../../ui/Refresh';
import { RowActions } from '../../ui/RowActions';
import { textActions } from '../../ui/textActions';
import { Text } from '../../ui/Text';
import { Icon } from '../../ui/icons';
import { rememberProgramme } from '../discovery/store';
import { StateView } from '../../ui/Blocks';
import { ActivitySheet } from './ActivitySheet';
import { useDueLabel } from './due';
import { iconOfActivity } from './icons';
import { byModel, filtered, overviewLimit, tally, type Activity, type Filter, type Meeting, type Overview } from './odoo';
import { ScheduleSheet, type ScheduleMode } from './ScheduleSheet';

const filters: Filter[] = ['all', 'overdue', 'today', 'planned'];

export function OdooActivities({
  items,
  sources,
}: {
  items: Resource<Overview>;
  sources?: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const tabSpace = useTabBarSpace();
  const { short } = useWindowClass();
  const listBottom = useCapsulePadding(tabSpace + (short ? space.lg : fabClearance));
  const router = useRouter();
  const { active } = useSession();
  const due = useDueLabel();
  const [filter, setFilter] = useState<Filter>('all');
  const [selected, setSelected] = useState<Activity | null>(null);
  const [form, setForm] = useState<ScheduleMode | null>(null);
  const activities = useMemo(() => items.data?.activities ?? [], [items.data]);
  const counts = useMemo(() => tally(activities), [activities]);
  const sections = useMemo(() => byModel(filtered(activities, filter), items.data?.groups ?? []), [activities, filter, items.data]);
  const meetings = items.data?.meetings ?? [];
  const arrive = useArrival(!items.data);

  const changed = () => {
    setSelected(null);
    setForm(null);
    void items.refresh();
  };

  const openRecord = (model: string, id: number) => {
    if (!active) return;
    setSelected(null);
    if (model === 'discuss.channel') router.navigate({ pathname: '/', params: { channel: String(id) } });
    else if (model === 'ck.engagement') {
      rememberProgramme(active.id, id);
      router.navigate('/discovery');
    } else void Linking.openURL(`${active.origin}/odoo/${model}/${id}`);
  };

  const time = (meeting: Meeting) => {
    if (meeting.allDay) return t('activities.allDay');
    const start = new Date(meeting.start.replace(' ', 'T') + 'Z');
    return Number.isNaN(start.getTime()) ? '' : new Intl.DateTimeFormat(i18n.language, { hour: '2-digit', minute: '2-digit' }).format(start);
  };

  return (
    <>
      <SectionList
        sections={sections}
        keyExtractor={(activity) => String(activity.id)}
        contentContainerStyle={[styles.list, { paddingBottom: listBottom }]}
        stickySectionHeadersEnabled={false}
        refreshControl={<Refresh onRefresh={items.refresh} />}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={styles.head}>
            <ChipRow inset={space.lg} testID="activities-filter">
              {sources ? (
                <>
                  <ChipGroup testID="activity-sources">{sources}</ChipGroup>
                  <ChipSeparator />
                </>
              ) : null}
              <ChipGroup testID="activities-filters">
                {filters.map((key) => (
                  <FilterChip
                    key={key}
                    label={t(`activities.filter.${key}`, { count: counts[key] })}
                    selected={key === filter}
                    onPress={() => setFilter(key)}
                    tone={key === 'overdue' && counts.overdue ? 'danger' : undefined}
                    testID={`activities-filter-${key}`}
                  />
                ))}
              </ChipGroup>
            </ChipRow>
            {meetings.length ? (
              <View style={styles.block} testID="activities-meetings">
                <Text variant="callout" tone="inkSoft" accessibilityRole="header">
                  {t('activities.meetingsToday', { count: meetings.length })}
                </Text>
                {meetings.map((meeting) => (
                  <Pressable
                    key={meeting.id}
                    accessibilityRole="button"
                    onPress={() => openRecord('calendar.event', meeting.id)}
                    style={({ pressed }) => [styles.row, styles.spaced, { backgroundColor: pressed ? colors.surface2 : colors.surface, borderColor: colors.line }]}
                    testID={`activities-meeting-${meeting.id}`}>
                    <View style={[styles.icon, { backgroundColor: colors.infoBand }]}>
                      <Icon name="meeting" size={20} color={colors.infoInk} />
                    </View>
                    <View style={styles.fill}>
                      <Text variant="callout">{meeting.name}</Text>
                      <Text variant="footnote" tone="inkFaint">
                        {time(meeting)}
                      </Text>
                    </View>
                    <Icon name="external" size={20} color={colors.inkFaint} />
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
        }
        renderSectionHeader={({ section }) => (
          <Text variant="callout" tone="inkSoft" accessibilityRole="header" style={styles.section} testID={`activities-section-${section.key}`}>
            {t('activities.sectionCount', { name: section.title, count: section.data.length })}
          </Text>
        )}
        renderItem={({ item }) => {
          const late = item.state === 'overdue';
          const when = due(item.deadline);
          const title = item.summary || item.typeName;
          const subtitle = item.resName ? `${when} · ${item.resName}` : when;
          return (
            <Appear animate={arrive} style={styles.spaced}>
              <RowActions
                title={title}
                subtitle={subtitle}
                actions={[
                  { key: 'open', icon: 'forward', label: t('row.open'), onPress: () => setSelected(item) },
                  ...(item.canWrite ? [{ key: 'edit', icon: 'sign' as const, label: t('activities.edit'), onPress: () => setForm({ kind: 'edit', activity: item }) }] : []),
                  ...(item.resId ? [{ key: 'record', icon: 'external' as const, label: t('activities.openRecord'), onPress: () => openRecord(item.resModel, item.resId) }] : []),
                  ...textActions(t, item.resName ? `${title}\n${item.resName}` : title),
                ]}
                start={item.canWrite ? ['edit'] : ['open']}
                end={item.resId ? ['record', 'more'] : ['copy', 'more']}
                testID={`activity-odoo-${item.id}`}>
                {(bind) => (
                  <Pressable
                    {...bind}
                    accessibilityRole="button"
                    accessibilityLabel={[title, item.resName, when].filter(Boolean).join(', ')}
                    onPress={() => setSelected(item)}
                    style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.surface2 : colors.surface, borderColor: colors.line }]}
                    testID={`activity-odoo-${item.id}`}>
                    <View style={[styles.icon, { backgroundColor: late ? colors.dangerBand : colors.surface2 }]}>
                      <Icon name={iconOfActivity(item.category, item.state)} size={20} color={late ? colors.dangerInk : colors.selectInk} />
                    </View>
                    <View style={styles.fill}>
                      <Text variant="callout" numberOfLines={2}>
                        {title}
                      </Text>
                      <Text variant="footnote" numberOfLines={1} style={{ color: late ? colors.dangerInk : colors.inkFaint }}>
                        {subtitle}
                      </Text>
                    </View>
                    <Icon name="forward" size={20} color={colors.inkFaint} />
                  </Pressable>
                )}
              </RowActions>
            </Appear>
          );
        }}
        ListFooterComponent={
          items.data?.truncated ? (
            <Text variant="footnote" tone="inkSoft" style={styles.footer} testID="activities-truncated">
              {t('activities.truncated', { count: overviewLimit })}
            </Text>
          ) : undefined
        }
        ListEmptyComponent={
          <StateView
            loading={items.loading}
            error={items.error}
            empty={{ title: filter === 'all' ? t('activities.noneTitle') : t('activities.noneFiltered'), icon: 'check' }}
            onRetry={() => void items.refresh()}
            testID="activities"
          />
        }
      />
      {selected ? (
        <ActivitySheet
          activity={selected}
          onClose={() => setSelected(null)}
          onChanged={changed}
          onEdit={() => {
            setForm({ kind: 'edit', activity: selected });
            setSelected(null);
          }}
          onNext={(next) => {
            setSelected(null);
            void items.refresh();
            setForm({ kind: 'record', resModel: next.resModel, resId: next.resId, resName: selected.resName, previousTypeId: next.previousTypeId });
          }}
          onOpenRecord={() => openRecord(selected.resModel, selected.resId)}
        />
      ) : null}
      {form ? <ScheduleSheet mode={form} onClose={() => setForm(null)} onSaved={changed} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingHorizontal: space.lg, paddingTop: space.sm, gap: space.sm, width: '100%', maxWidth: readableWidth, alignSelf: 'center', flexGrow: 1 },
  head: { gap: space.md, paddingBottom: space.sm },
  block: { gap: space.sm },
  footer: { paddingTop: space.md, textAlign: 'center' },
  section: { paddingTop: space.md, paddingBottom: space.xs, paddingHorizontal: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.card, borderWidth: stroke.thin },
  spaced: { marginBottom: space.sm },
  icon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
