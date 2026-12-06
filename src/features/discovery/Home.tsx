import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from '../../ui/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useConnection } from '../../api/network';
import { useResource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { useFormatters } from '../../i18n';
import { Panes } from '../../layout/Panes';
import { useCapsulePadding } from '../../layout/capsuleRoom';
import { useBottomInset } from '../../ui/insets';
import { useScreenFocused } from '../../layout/split';
import { useWindowClass } from '../../layout/windowClass';
import { TopAppBar } from '../../ui/AppBar';
import { BackButton } from '../../ui/BackButton';
import { radius, space, stroke, useTheme } from '../../theme';
import { useArrival } from '../../theme/motion';
import { Appear } from '../../ui/Appear';
import { Section } from '../../ui/List';
import { RowActions, type RowBind } from '../../ui/RowActions';
import { RowIcon } from '../../ui/RowIcon';
import { Text } from '../../ui/Text';
import { ConnectionBanner } from '../../ui/Banner';
import { textActions } from '../../ui/textActions';
import { counts, findings, panel, type Panel, type Programme } from './api';
import { readProgrammes } from './programmes';
import { CoworkerThread } from './CoworkerThread';
import { PushHeader } from '../../ui/PushHeader';
import { openConversation, rememberProgramme, useLastProgramme, useOpenConversation } from './store';
import { Icon, type IconName } from '../../ui/icons';
import { IconButton } from '../../ui/IconButton';
import { Behind } from '../../ui/cover';
import { Card, Chip, StateView } from '../../ui/Blocks';
import { useLatestConversation } from './useLatestConversation';
import { Refresh } from '../../ui/Refresh';
import { pill } from '../../ui/pill';
import { ComposerCapsule, ComposerSurface, composerStyles } from '../chat/ui/composer/Shell';
import { useSolidCapsule } from '../chat/ui/composer/Controls';

export function useCurrentProgramme(): { list: ReturnType<typeof useResource<Programme[]>>; current: Programme | null } {
  const { active } = useSession();
  const list = useResource('discovery.programmes', readProgrammes, 60_000, true);
  const last = useLastProgramme(active?.id ?? null);
  const rows = list.data ?? [];
  const current = rows.find((row) => row.id === last) ?? rows[0] ?? null;
  return { list, current };
}

function Metric({ icon, value, label }: { icon: IconName; value: string; label: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.metric} accessible accessibilityLabel={`${value} ${label}`}>
      <Icon name={icon} size={16} color={colors.inkSoft} />
      <Text variant="callout" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={styles.shrink}>
        <Text variant="callout" style={styles.strong}>{value}</Text> {label}
      </Text>
    </View>
  );
}

function Summary({ data, programme }: { data: Panel; programme: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { number } = useFormatters();
  const tally = useResource(`discovery.counts.${programme}`, (account) => counts(account, programme), undefined, true);
  const { question_answered: answered, question_total: total, gates_signed: signed, gates_total: gates } = data.progress;
  const share = total ? Math.min(1, answered / total) : 0;
  return (
    <Card testID="programme-summary">
      <View style={styles.rowWrap}>
        {data.state === 'discovery' ? null : <Chip tone="select" label={data.state_label || data.state} />}
        {gates ? (
          <Text variant="footnote" tone="inkSoft">
            {t('discovery.home.gates', { signed: number(signed), total: number(gates) })}
          </Text>
        ) : null}
      </View>
      <View style={styles.metrics}>
        <Metric icon="thread" value={tally.data ? number(tally.data.evidence) : '–'} label={t('discovery.home.evidence')} />
        <Metric icon="bulb" value={tally.data ? number(tally.data.findings) : '–'} label={t('discovery.home.findings')} />
        <Metric icon="doc" value={number(data.sources)} label={t('discovery.home.sources')} />
      </View>
      <Text variant="footnote" tone="inkSoft">
        {t('discovery.home.questions')} · <Text variant="footnote" style={styles.strong}>{t('discovery.home.answered', { answered: number(answered), total: number(total) })}</Text>
      </Text>
      <View
        style={[styles.track, { backgroundColor: colors.line }]}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: total, now: answered }}>
        <View style={[styles.bar, { backgroundColor: colors.ok, width: `${Math.round(share * 100)}%` }]} />
      </View>
    </Card>
  );
}

function Line({
  icon,
  title,
  detail,
  onPress,
  testID,
  bind,
}: {
  bind?: RowBind;
  icon: IconName;
  title: string;
  detail?: string;
  onPress?: () => void;
  testID?: string;
}) {
  const { colors } = useTheme();
  const body = (
    <>
      <RowIcon name={icon} />
      <View style={styles.lineText}>
        <Text variant="callout" style={styles.strong}>
          {title}
        </Text>
        {detail ? (
          <Text variant="footnote" tone="inkSoft">
            {detail}
          </Text>
        ) : null}
      </View>
      {onPress ? <Icon name="forward" size={20} color={colors.inkFaint} /> : null}
    </>
  );
  return onPress ? (
    <Pressable
      {...bind}
      accessibilityRole="button"
      onPress={onPress}
      testID={testID}
      android_ripple={{ color: colors.select }}
      style={({ pressed }) => [styles.line, pressed ? { backgroundColor: colors.surface2 } : bind && { backgroundColor: colors.surface }]}>
      {body}
    </Pressable>
  ) : (
    <View style={styles.line} testID={testID}>
      {body}
    </View>
  );
}

function AskBar({ name, onPress }: { name: string; onPress: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const solid = useSolidCapsule();
  const bottom = useBottomInset(space.sm);
  const label = t('discovery.home.ask', { name });
  return (
    <View pointerEvents="box-none" style={[styles.askDock, { paddingBottom: bottom }]}>
      <ComposerSurface even testID="discovery-ask-dock">
        <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} testID="discovery-ask" style={({ pressed }) => [styles.askPress, pressed && styles.askPressed]}>
          <ComposerCapsule solid={solid}>
            <View style={[composerStyles.capsuleButton, styles.askIcon]}>
              <Icon name="sparkle" color={colors.selectInk} />
            </View>
            <View style={[composerStyles.field, styles.askField]}>
              <Text tone="inkSoft" numberOfLines={1} style={styles.askText}>
                {label}
              </Text>
            </View>
          </ComposerCapsule>
        </Pressable>
      </ComposerSurface>
    </View>
  );
}

export function DiscoveryHome() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const listBottom = useCapsulePadding(space.xxl + pill.composer.height + space.sm + useBottomInset(0));
  const router = useRouter();
  const { active } = useSession();
  const { windowClass } = useWindowClass();
  const expanded = windowClass === 'expanded';
  const { list, current } = useCurrentProgramme();
  const programme = current?.id ?? 0;
  const account = active?.id ?? '';
  const programmePanel = useResource(programme ? `discovery.panel.${programme}` : null, (signedIn) => panel(signedIn, programme), undefined, true);
  const latest = useResource(programme ? `discovery.findings.${programme}` : null, (signedIn) => findings(signedIn, programme), undefined, true);
  const conversation = useOpenConversation(account, programme);
  const [focusCard, setFocusCard] = useState<number>();
  const [focusInput, setFocusInput] = useState(0);
  const threadActive = useRef(false);
  const shownClass = useRef(windowClass);
  const focused = useScreenFocused();

  useEffect(() => {
    const before = shownClass.current;
    shownClass.current = windowClass;
    if (before === 'expanded' && windowClass !== 'expanded' && threadActive.current && programme && focused.current) {
      threadActive.current = false;
      router.push({ pathname: '/program/[id]/coworker', params: { id: String(programme) } });
    }
  }, [windowClass, programme, router, focused]);
  useLatestConversation(programme);

  useEffect(() => {
    if (current && active) rememberProgramme(active.id, current.id);
  }, [current, active]);

  const openCoworker = (fresh: boolean) => {
    if (fresh) {
      openConversation(account, programme, null);
      setFocusCard(undefined);
    }
    if (expanded) {
      setFocusInput((count) => count + 1);
      threadActive.current = true;
    }
    else router.push({ pathname: '/program/[id]/coworker', params: { id: String(programme), ask: '1' } });
  };

  const showFinding = (id: number) => {
    router.push({ pathname: '/program/finding/[id]', params: { id: String(id), programme: String(programme) } });
  };
  const openCard = (packet: { id: number; conversation_id: number }) => {
    if (expanded) {
      if (packet.conversation_id) openConversation(account, programme, packet.conversation_id);
      setFocusCard(packet.id);
      threadActive.current = true;
    } else {
      router.push({ pathname: '/program/card/[id]', params: { id: String(packet.id), programme: String(programme), conversation: String(packet.conversation_id) } });
    }
  };

  const refresh = () => Promise.all([list.refresh(), programmePanel.refresh(), latest.refresh()]);
  const connection = useConnection({
    shown: !!current && programmePanel.data !== undefined,
    failed: [list.error, programmePanel.error, latest.error].some((error) => error !== undefined),
    refresh,
  });

  const arrive = useArrival(!programmePanel.data);

  const home = (
    <View style={styles.fill}>
      <TopAppBar title={t('work.discovery')} navigation={<BackButton fallback="/work" />} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: listBottom }]}
        refreshControl={<Refresh onRefresh={refresh} />}
        showsVerticalScrollIndicator={false}
        testID="discovery-home">
        <ConnectionBanner notice={connection.notice} onRetry={refresh} parentGap={space.lg} testID="discovery-connection" />
        {current ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('discovery.home.switch', { name: current.name })}
            onPress={() => router.push('/program/pick')}
            testID="programme-switch"
            style={({ pressed }) => [styles.switch, { backgroundColor: pressed ? colors.select : colors.surface, borderColor: colors.line }]}>
            <Text variant="callout" tone="selectInk" numberOfLines={1} style={styles.shrink}>
              {current.name}
            </Text>
            <Icon name="chevronDown" size={20} color={colors.selectInk} />
          </Pressable>
        ) : null}
        {!current ? (
          <StateView
            offline={!connection.online}
            loading={list.loading && !list.data}
            error={list.error}
            empty={{ title: t('discovery.home.noneTitle'), icon: 'compass' }}
            onRetry={() => void list.refresh()}
            testID="discovery-programmes"
          />
        ) : programmePanel.data ? (
          <Appear animate={arrive} style={styles.stack}>
            <Summary data={programmePanel.data} programme={programme} />
            {programmePanel.data.packets.length || programmePanel.data.needs_you.length ? (
              <Section title={t('discovery.home.waiting')}>
                {programmePanel.data.packets.map((packet) => (
                  <RowActions
                    key={`packet-${packet.id}`}
                    title={packet.name}
                    actions={[{ key: 'open', icon: 'forward', label: t('row.open'), onPress: () => openCard(packet) }, ...textActions(t, packet.name)]}
                    start={['copy']}
                    end={['share', 'more']}
                    testID={`waiting-card-${packet.id}`}>
                    {(bind) => <Line bind={bind} icon="decision" title={packet.name} onPress={() => openCard(packet)} testID={`waiting-card-${packet.id}`} />}
                  </RowActions>
                ))}
                {programmePanel.data.needs_you.map((line) => (
                  <Line key={`agenda-${line.kind}`} icon="bulb" title={line.headline} />
                ))}
              </Section>
            ) : null}
            <Section>
              <Line
                icon="doc"
                title={t('discovery.home.evidenceAndFindings')}
                onPress={() => router.push(`/program/${programme}/evidence`)}
                testID="open-evidence"
              />
              <Line
                icon="docTable"
                title={t('reader.documents')}
                onPress={() => router.push({ pathname: '/program/[id]/documents', params: { id: String(programme) } })}
                testID="open-documents"
              />
              <Line
                icon="history"
                title={t('discovery.home.conversations')}
                onPress={() => router.push(`/program/${programme}/conversations`)}
                testID="open-conversations"
              />
              <Line
                icon="steps"
                title={t('records.sections')}
                detail={t('records.sectionsDetail')}
                onPress={() => router.push(`/program/${programme}/sections`)}
                testID="open-sections"
              />
            </Section>
            {latest.data?.length ? (
              <Section title={t('discovery.home.recent')}>
                {latest.data.slice(0, 3).map((row) => {
                  const openFinding = () => showFinding(row.id);
                  return (
                    <RowActions
                      key={row.id}
                      title={row.name}
                      actions={[{ key: 'open', icon: 'forward', label: t('row.open'), onPress: openFinding }, ...textActions(t, row.name)]}
                      start={['copy']}
                      end={['share', 'more']}
                      testID={`recent-finding-${row.id}`}>
                      {(bind) => <Line bind={bind} icon="bulb" title={row.name} onPress={openFinding} testID={`recent-finding-${row.id}`} />}
                    </RowActions>
                  );
                })}
              </Section>
            ) : null}
          </Appear>
        ) : (
          <StateView
            offline={!connection.online}
            loading={programmePanel.loading || !programmePanel.error}
            error={programmePanel.error}
            onRetry={() => void programmePanel.refresh()}
            testID="discovery-panel"
          />
        )}
      </ScrollView>
      {current && programmePanel.data && !expanded ? <AskBar name={current.name} onPress={() => openCoworker(true)} /> : null}
    </View>
  );

  const detail = current ? (
    <View style={styles.fill}>
      <Behind>
      <PushHeader
        back={false}
        title={t('discovery.thread.title')}
        subtitle={current.name}
        actions={
          <>
            <IconButton icon="history" label={t('discovery.home.conversations')} onPress={() => router.push(`/program/${programme}/conversations`)} />
            <IconButton icon="sparkle" label={t('discovery.thread.new')} onPress={() => openCoworker(true)} testID="coworker-new" />
          </>
        }
      />
      </Behind>
      <CoworkerThread key={`${account}-${programme}-${conversation ?? 'new'}`} programme={programme} focusCard={focusCard} focusInput={focusInput} testID="coworker" />
    </View>
  ) : (
    <View style={[styles.fill, { backgroundColor: colors.surface2 }]} />
  );

  return (
    <SafeAreaView edges={['right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="tab-discovery">
      <Panes list={home} detail={detail} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
  strong: { fontWeight: '600' },
  content: { paddingHorizontal: space.lg, paddingTop: space.sm, gap: space.lg, width: '100%', maxWidth: 720, alignSelf: 'center' },
  stack: { gap: space.lg },
  switch: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.xs,
    minHeight: 44,
    maxWidth: '100%',
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    borderWidth: stroke.thin,
  },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg, rowGap: space.xs },
  metric: { flexDirection: 'row', alignItems: 'center', gap: space.xs, maxWidth: '100%' },
  track: { height: 6, borderRadius: radius.pill, overflow: 'hidden' },
  bar: { height: 6 },
  askDock: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  askPress: { flex: 1 },
  askPressed: { opacity: 0.8 },
  askIcon: { alignItems: 'center', justifyContent: 'center' },
  askField: { alignItems: 'center' },
  askText: { flex: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60, paddingHorizontal: space.lg, paddingVertical: space.md },
  lineText: { flex: 1, gap: 2 },
});
