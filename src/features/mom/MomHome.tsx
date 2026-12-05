import { useFocusEffect, useRouter } from 'expo-router';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '../../ui/IconButton';
import { useCan } from '../../auth/useAccess';
import { MoreSheet } from './MoreSheet';
import { StatusRow } from './StatusRow';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useConnection } from '../../api/network';
import { useResource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { useCapsulePadding } from '../../layout/capsuleRoom';
import { useBottomInset } from '../../ui/insets';
import { Panes } from '../../layout/Panes';
import { readableWidth, useOneLineUntilScaled, useWindowClass } from '../../layout/windowClass';
import { TopAppBar } from '../../ui/AppBar';
import { BackButton } from '../../ui/BackButton';
import { radius, space, stroke, useTheme } from '../../theme';
import { useArrival } from '../../theme/motion';
import { Appear } from '../../ui/Appear';
import { Button } from '../../ui/Button';
import { Text } from '../../ui/Text';
import { ConnectionBanner } from '../../ui/Banner';
import { Segmented, StateView } from '../../ui/Blocks';
import { ChoiceSheet } from '../../ui/ChoiceSheet';
import { Icon } from '../../ui/icons';
import { Pressable } from '../../ui/Pressable';
import { board, boardPageSize, type Board } from './api';
import { MeetingView } from './MeetingView';
import { MeetingChip, MeetingStatusIcon, RecordingCard, SmallButton, UploadCard, needsAction, finalOf, statusTone, useMomFormat, useStatusLabel } from './parts';
import { RecorderBar } from './RecorderScreen';
import { RemoveRecording } from './RemoveRecording';
import { RowActions } from '../../ui/RowActions';
import { textActions } from '../../ui/textActions';
import { useRecording } from './recorder';
import { useUploads } from './uploads';
import { Refresh } from '../../ui/Refresh';
import { useStaged } from '../../ui/useStaged';

type Stage = 'all' | 'draft' | 'final';

export function MomHome() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { active } = useSession();
  const { windowClass } = useWindowClass();
  const expanded = windowClass === 'expanded';
  const inset = useBottomInset(0);
  const listBottom = useCapsulePadding(space.xxl + (expanded ? 0 : inset), expanded ? inset : 0);
  const [limit, setLimit] = useState(boardPageSize);
  const [selection, setSelection] = useState<{ account: string; meeting: number } | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [stage, setStage] = useState<Stage>('all');
  const [programmeId, setProgrammeId] = useState('all');
  const momAdmin = useCan('mom.admin');
  const [removing, setRemoving] = useState<{ meeting: number; title: string } | null>(null);
  const selected = selection && selection.account === active?.id ? selection.meeting : null;
  const meetings = useResource(`mom.board.${programmeId === 'all' ? 0 : programmeId}.${limit}`, (account) => board(account, limit, programmeId === 'all' ? 0 : Number(programmeId)), undefined, limit === boardPageSize);
  const programmes = { data: meetings.data?.programmes };
  const uploads = useUploads(active?.id ?? null);
  const recording = useRecording();
  const ownRecording = recording && recording.account === active?.id ? recording : null;
  const shownClass = useRef(windowClass);

  useEffect(() => {
    const before = shownClass.current;
    shownClass.current = windowClass;
    if (before === 'expanded' && windowClass !== 'expanded' && selected) {
      setSelection(null);
      router.push({ pathname: '/mom/[meeting]', params: { meeting: String(selected) } });
    }
  }, [windowClass, selected, router]);

  const open = useCallback(
    (meeting: number) => {
      if (expanded && active) setSelection({ account: active.id, meeting });
      else router.push({ pathname: '/mom/[meeting]', params: { meeting: String(meeting) } });
    },
    [expanded, active, router],
  );
  const remove = useCallback((meeting: number, title: string) => setRemoving({ meeting, title }), []);

  const rows = meetings.data?.meetings ?? [];
  const review = rows.filter(needsAction);
  const drafts = rows.filter((row) => !needsAction(row) && !finalOf(row));
  const finals = rows.filter((row) => !!finalOf(row));
  const sections: { key: string; title: string; rows: Board['meetings'] }[] =
    stage === 'all'
      ? [
          { key: 'review', title: t('mom.stageReview'), rows: review },
          { key: 'draft', title: t('mom.stageDraft'), rows: drafts },
          { key: 'final', title: t('mom.stageFinal'), rows: finals },
        ].filter((one) => one.rows.length)
      : stage === 'draft'
        ? [{ key: 'draft', title: t('mom.stageDraft'), rows: [...review, ...drafts] }]
        : [{ key: 'final', title: t('mom.stageFinal'), rows: finals }];
  const ordered = sections.flatMap((one) => one.rows);
  const [shownOnce, setShownOnce] = useState(false);
  useFocusEffect(useCallback(() => setShownOnce(true), []));
  const staged = useStaged(shownOnce ? ordered.length : Math.min(ordered.length, firstRows), firstRows, laterRows);
  const visible = new Set(ordered.slice(0, staged));
  const visibleSections = sections
    .map((one) => ({ ...one, total: one.rows.length, rows: one.rows.filter((row) => visible.has(row)) }))
    .filter((one) => one.rows.length);
  const arrive = useArrival(!meetings.data);
  const refreshMeetings = () => void meetings.refresh();
  const connection = useConnection({ shown: rows.length > 0, failed: meetings.error !== undefined, refresh: refreshMeetings });
  const programmeName = programmeId === 'all' ? t('mom.allProgrammes') : programmes?.data?.find((row) => String(row.id) === programmeId)?.name ?? t('mom.allProgrammes');
  const menu = <IconButton icon="more" label={t('mom.menu.title')} onPress={() => setMoreOpen(true)} testID="mom-menu" />;
  const picker = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('mom.pickProgramme')}
      onPress={() => setPickerOpen(true)}
      hitSlop={pickerSlop}
      testID="mom-programme"
      style={({ pressed }) => [styles.picker, { backgroundColor: pressed ? colors.surface2 : colors.spineChip }]}>
      <View style={[styles.pickerDot, { backgroundColor: colors.focus }]} />
      <Text variant="footnote" numberOfLines={1} style={[styles.pickerName, { color: colors.onSpine }]}>
        {programmeName}
      </Text>
      <Icon name="chevronDown" size={16} color={colors.spineSoft} />
    </Pressable>
  );
  const list = (
    <View style={styles.fill}>
      <TopAppBar
        title={t('work.mom')}
        navigation={<BackButton fallback="/work" />}
        actions={
          <>
            {picker}
            {menu}
          </>
        }
      />
      <Segmented
        options={[
          { value: 'all', label: t('mom.stageAll') },
          { value: 'draft', label: meetings.data ? t('mom.stageDraftCount', { count: review.length + drafts.length }) : t('mom.stageDraft') },
          { value: 'final', label: meetings.data ? t('mom.stageFinalCount', { count: finals.length }) : t('mom.stageFinal') },
        ]}
        value={stage}
        onChange={setStage}
        inset={space.lg}
        testID="mom-stage"
      />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: listBottom }]}
        refreshControl={<Refresh onRefresh={meetings.refresh} testID="mom-refresh" />}
        showsVerticalScrollIndicator={false}
        testID="mom-home">
        <ConnectionBanner notice={connection.notice} onRetry={refreshMeetings} parentGap={space.lg} testID="mom-connection" />
        <StatusRow onOpenMeeting={open} />
        {ownRecording ? (
          <RecordingCard recording={ownRecording} onOpen={() => router.push('/mom/record')} />
        ) : (
          <Button label={t('mom.record')} onPress={() => router.push('/mom/new')} testID="mom-record" />
        )}
        {uploads.map((upload) => (
          <UploadCard key={upload.key} upload={upload} />
        ))}
        {rows.length ? (
          <Appear animate={arrive} style={styles.stack}>
            {visibleSections.map((section) => (
              <View key={section.key}>
                <View style={styles.sectionHead}>
                  <Text variant="headline" accessibilityRole="header">
                    {section.title}
                  </Text>
                  <Text variant="button" tone="inkSoft">
                    {section.total}
                  </Text>
                </View>
                <View style={[styles.group, { backgroundColor: colors.surface, borderColor: colors.line }]} testID={`mom-group-${section.key}`}>
                  {section.rows.map((row, index) => (
                    <View key={row.id}>
                      {index ? <View style={[styles.divider, { backgroundColor: colors.line }]} testID="mom-divider" /> : null}
                      <MeetingLine row={row} hideProgramme={programmeId !== 'all'} selected={expanded ? selected === row.id : undefined} onOpen={open} onRemove={remove} />
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </Appear>
        ) : (
          <StateView
            offline={!connection.online}
            loading={meetings.loading && !meetings.data}
            error={meetings.error}
            empty={{ title: t('mom.noneTitle'), icon: 'minutes' }}
            onRetry={refreshMeetings}
            testID="mom-meetings"
          />
        )}
        {meetings.data && meetings.data.total > rows.length ? (
          <SmallButton label={t('mom.more')} onPress={() => setLimit((count) => count + boardPageSize)} testID="mom-more" />
        ) : null}
      </ScrollView>
      {pickerOpen ? (
        <ChoiceSheet
          title={t('mom.pickProgramme')}
          options={[{ value: 'all', label: t('mom.allProgrammes') }, ...(programmes?.data ?? []).map((row) => ({ value: String(row.id), label: row.name }))]}
          value={programmeId}
          onPick={(next) => {
            setProgrammeId(next);
            setPickerOpen(false);
          }}
          onClose={() => setPickerOpen(false)}
          testID="mom-programme-sheet"
        />
      ) : null}
    </View>
  );

  const detail = (
    <View style={styles.fill}>
      {ownRecording ? <RecorderBar recording={ownRecording} /> : null}
      {selected ? (
        <MeetingView key={selected} meeting={selected} back={false} />
      ) : (
        <View style={[styles.fill, styles.center, { backgroundColor: colors.surface2 }]}>
          <Text tone="inkSoft" style={styles.centerText}>
            {t('mom.detail.pick')}
          </Text>
        </View>
      )}
    </View>
  );

  return (
    <SafeAreaView edges={expanded ? ['right', 'bottom'] : ['right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="tab-mom">
      <Panes list={list} detail={detail} />
      {moreOpen ? (
        <MoreSheet
          title={t('mom.menu.title')}
          groups={[
            {
              key: 'work',
              actions: [
                { key: 'followups', icon: 'steps', label: t('mom.followups.title'), detail: t('mom.followups.menuDetail'), onPress: () => router.push('/mom/followups') },
                { key: 'clientOrg', icon: 'people' as const, label: t('mom.clientOrg.title'), detail: t('mom.clientOrg.menuDetail'), onPress: () => router.push('/mom/client-org') },
              ],
            },
            {
              key: 'lists',
              title: t('mom.menu.lists'),
              actions: [
                { key: 'recordings', icon: 'wave', label: t('mom.records.recordings'), onPress: () => router.push({ pathname: '/mom/list/[kind]', params: { kind: 'recordings' } }) },
                { key: 'minutes', icon: 'minutes', label: t('mom.records.minutes'), onPress: () => router.push({ pathname: '/mom/list/[kind]', params: { kind: 'minutes' } }) },
                { key: 'removals', icon: 'trash', label: t('mom.records.removals'), onPress: () => router.push({ pathname: '/mom/list/[kind]', params: { kind: 'removals' } }) },
              ],
            },
            {
              key: 'admin',
              title: t('mom.admin.group'),
              actions: [
                { key: 'keys', icon: 'lock' as const, label: t('mom.admin.keys.title'), onPress: () => router.push({ pathname: '/mom/admin/[part]', params: { part: 'keys' } }) },
                ...(momAdmin
                  ? [
                      { key: 'import', icon: 'cloudUpload' as const, label: t('mom.admin.import.title'), onPress: () => router.push({ pathname: '/mom/admin/[part]', params: { part: 'import' } }) },
                      { key: 'settings', icon: 'steps' as const, label: t('mom.admin.settings.title'), onPress: () => router.push({ pathname: '/mom/admin/[part]', params: { part: 'settings' } }) },
                    ]
                  : []),
              ],
            },
          ]}
          onClose={() => setMoreOpen(false)}
        />
      ) : null}
      {removing && active ? (
        <RemoveRecording
          account={active}
          meeting={removing.meeting}
          title={removing.title}
          onRemoved={() => void meetings.refresh()}
          onClose={() => setRemoving(null)}
        />
      ) : null}
    </SafeAreaView>
  );
}

const MeetingLine = memo(function MeetingLine({
  row,
  hideProgramme,
  selected,
  onOpen,
  onRemove,
}: {
  row: Board['meetings'][number];
  hideProgramme: boolean;
  selected: boolean | undefined;
  onOpen: (meeting: number) => void;
  onRemove: (meeting: number, title: string) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const format = useMomFormat();
  const statusLabel = useStatusLabel();
  const tone = statusTone(row);
  const band = tone === 'ok' ? colors.okBand : tone === 'warn' ? colors.warnBand : tone === 'danger' ? colors.dangerBand : tone === 'info' ? colors.infoBand : colors.surface2;
  const status = statusLabel(row);
  const lines = useOneLineUntilScaled();
  const meta = [format.day(row.day), hideProgramme ? '' : row.programme.name].filter(Boolean).join(' · ');
  const summary = [row.name, meta, status].filter(Boolean).join('\n');
  return (
    <RowActions
      title={row.name}
      subtitle={row.programme.name}
      actions={[
        { key: 'open', icon: 'forward', label: t('row.open'), onPress: () => onOpen(row.id) },
        ...textActions(t, summary),
        ...(row.recordings
          ? [{ key: 'remove', icon: 'trash' as const, label: t('mom.remove.action'), tone: 'danger' as const, onPress: () => onRemove(row.id, row.name) }]
          : []),
      ]}
      start={['share']}
      end={row.recordings ? ['remove', 'more'] : ['more']}
      testID={`meeting-${row.id}`}>
      {(bind) => (
        <Pressable
          {...bind}
          accessibilityRole="button"
          accessibilityLabel={[row.name, status, meta].filter(Boolean).join(', ')}
          accessibilityState={selected === undefined ? undefined : { selected }}
          onPress={() => onOpen(row.id)}
          android_ripple={{ color: colors.select }}
          testID={`meeting-${row.id}`}
          style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surface2 }]}>
          <View style={[styles.tile, { backgroundColor: band }]}>
            <MeetingStatusIcon row={row} />
          </View>
          <View style={styles.rowText}>
            <Text variant="row" numberOfLines={lines}>
              {row.name}
            </Text>
            <View style={styles.rowMeta}>
              <MeetingChip row={row} />
              <Text variant="footnote" tone="inkSoft" numberOfLines={1} style={styles.flex}>
                {meta}
              </Text>
            </View>
          </View>
        </Pressable>
      )}
    </RowActions>
  );
});

const firstRows = 10;
const tileSize = 40;
const pickerHeight = 32;
const pickerSlop = { top: 8, bottom: 8, left: 0, right: 0 };
const laterRows = 5;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', padding: space.xl },
  centerText: { textAlign: 'center', maxWidth: readableWidth },
  content: { paddingHorizontal: space.lg, paddingTop: space.lg, gap: space.md, width: '100%', maxWidth: readableWidth, alignSelf: 'center' },
  stack: { gap: space.md },
  picker: { flexDirection: 'row', alignItems: 'center', gap: space.x6, height: pickerHeight, paddingHorizontal: space.x10, borderRadius: radius.pill, maxWidth: 170 },
  pickerDot: { width: 6, height: 6, borderRadius: radius.pill },
  pickerName: { flexShrink: 1 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 2, paddingBottom: space.md },
  group: { borderRadius: radius.card, borderWidth: stroke.thin, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md },
  divider: { height: stroke.thin, marginLeft: space.md + tileSize + space.md },
  tile: { width: tileSize, height: tileSize, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, gap: space.xs },
  rowMeta: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
});
