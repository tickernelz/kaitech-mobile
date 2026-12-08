import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSession } from '../../auth/session';
import { useCapsulePadding } from '../../layout/capsuleRoom';
import { useTabBarSpace } from '../../layout/tabBar';
import { readableWidth, useWindowClass } from '../../layout/windowClass';
import { SearchButton, SettingsButton } from '../../ui/SearchButton';
import { radius, space, useTheme } from '../../theme';
import { TopAppBar } from '../../ui/AppBar';
import { Icon, type IconName } from '../../ui/icons';
import { Pressable } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { useRecording } from '../mom/recorder';
import { useUploads } from '../mom/uploads';
import { useResource } from '../../api/resource';
import { readProgrammes } from '../discovery/programmes';
import { mailboxes, mailboxesPath } from '../email/api';
import { useLastProgramme } from '../discovery/store';
import { useWaitingApprovals } from '../approvals/useApprovals';
import { useAttendanceToday } from '../attendance/AttendanceCard';
import { useCan } from '../../auth/useAccess';
import { useContractList } from '../contracts/useContracts';

type Module = { key: string; icon: IconName; label: string; href: Href; badge?: number; tone?: 'warn' | 'ok'; spoken?: string };

export function tileLabel(label: string): string {
  const words = label.trim().split(/\s+/);
  const cuts = words.slice(1).map((_, at) => [words.slice(0, at + 1).join(' '), words.slice(at + 1).join(' ')]);
  const longest = (pair: string[]) => Math.max(...pair.map((line) => line.length));
  return cuts.length ? cuts.reduce((best, pair) => (longest(pair) < longest(best) ? pair : best)).join('\n') : words[0];
}

function Tile({ module, wide }: { module: Module; wide: boolean }) {
  const { colors } = useTheme();
  const router = useRouter();
  const fill = module.tone === 'warn' ? colors.warnBand : module.tone === 'ok' ? colors.okBand : colors.select;
  const ink = module.tone === 'warn' ? colors.warnInk : module.tone === 'ok' ? colors.okInk : colors.selectInk;
  const label = wide ? module.label : tileLabel(module.label);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={module.spoken ?? module.label} onPress={() => router.push(module.href)} style={wide ? styles.wideTile : styles.tile} testID={`work-${module.key}`}>
      {({ pressed }) => (
        <>
          <View style={[styles.glyph, wide && styles.wideGlyph, { backgroundColor: fill, opacity: pressed ? 0.8 : 1 }]} testID={`work-${module.key}-glyph`}>
            <Icon name={module.icon} size={wide ? 26 : 24} color={ink} />
            {module.badge ? (
              <View style={[styles.badge, { backgroundColor: colors.danger }]}>
                <Text variant="label" tone="onDanger" maxFontSizeMultiplier={1.2}>
                  {module.badge > 9 ? '9+' : module.badge}
                </Text>
              </View>
            ) : null}
          </View>
          <Text variant="footnote" numberOfLines={label.includes('\n') ? 2 : 1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.3} style={styles.label} testID={`work-${module.key}-label`}>
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

function Group({ title, modules, wide }: { title: string; modules: Module[]; wide: boolean }) {
  return (
    <View style={wide ? styles.wideGroup : styles.group}>
      <Text variant="headline" accessibilityRole="header">
        {title}
      </Text>
      <View style={wide ? styles.wideTiles : styles.tiles}>
        {modules.map((module) => (
          <Tile key={module.key} module={module} wide={wide} />
        ))}
      </View>
    </View>
  );
}

export function WorkScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { active } = useSession();
  const wide = useWindowClass().windowClass !== 'compact';
  const recording = useRecording();
  const recordingHere = recording !== null && recording.account === active?.id;
  const uploads = useUploads(active?.id ?? null);
  const running = uploads.filter((one) => one.state === 'sending' || one.state === 'queued' || one.state === 'waiting').length + (recordingHere ? 1 : 0);
  const listBottom = useCapsulePadding(space.xxl + useTabBarSpace());
  const team = useCan('team');
  const email = useResource(mailboxesPath, mailboxes, 60_000, true);
  const unreadEmail = (email.data?.mailboxes ?? []).reduce((sum, one) => sum + one.unread, 0);
  const meetings: Module[] = [
    { key: 'record', icon: 'mic', label: t('work.record'), href: recordingHere ? '/mom/record' : '/mom/new' },
    { key: 'mom', icon: 'minutes', label: t('work.mom'), href: '/mom' },
    { key: 'recordings', icon: 'wave', label: t('work.recordings'), href: '/mom/list/recordings', badge: running },
    { key: 'calendar', icon: 'calendar', label: t('work.calendar'), href: '/calendar' },
    { key: 'email', icon: 'mail', label: t('work.email'), href: '/email', badge: unreadEmail, spoken: unreadEmail ? t('work.emailUnread', { count: unreadEmail }) : undefined },
    ...(team ? [{ key: 'kaispace', icon: 'kaispace' as const, label: t('work.kaispace'), href: '/kaispace' as Href }] : []),
  ];
  const programmes = useResource('discovery.programmes', readProgrammes, 60_000, true);
  const last = useLastProgramme(active?.id ?? null);
  const programme = (programmes.data ?? []).find((row) => row.id === last)?.id ?? programmes.data?.[0]?.id ?? null;
  const approvals = useWaitingApprovals();
  const hr = useAttendanceToday();
  const contracts = useContractList(team);
  const signable = contracts.data?.needsAction.length ?? 0;
  const attendance: Module[] = [];
  if (hr.offered) {
    attendance.push({ key: 'attendance', icon: 'fingerprint', label: t('work.checkIn'), href: '/attendance', tone: 'ok' });
    attendance.push({ key: 'leave', icon: 'vacation', label: t('work.leave'), href: '/leave', tone: 'ok' });
  }
  if (approvals.available) {
    attendance.push({ key: 'approvals', icon: 'approval', label: t('work.approvals'), href: '/approvals', badge: approvals.count, tone: 'warn', spoken: approvals.count ? t('work.approvalsWaiting', { count: approvals.count }) : undefined });
  }
  if (contracts.data) {
    attendance.push({ key: 'contracts', icon: 'contract', label: t('work.contracts'), href: '/contracts', badge: signable, tone: signable ? 'warn' : undefined, spoken: signable ? t('work.contractsWaiting', { count: signable }) : undefined });
  }
  const data: Module[] = [
    { key: 'files', icon: 'folder', label: t('work.files'), href: '/files' },
    ...(programme ? [{ key: 'documents', icon: 'doc' as const, label: t('work.documents'), href: { pathname: '/program/[id]/documents', params: { id: String(programme) } } as Href }] : []),
    { key: 'flows', icon: 'steps', label: t('work.flows'), href: '/program/flows' },
    { key: 'tables', icon: 'table', label: t('work.tables'), href: '/tables' },
    { key: 'discovery', icon: 'compass', label: t('work.discovery'), href: '/discovery' },
  ];
  return (
    <SafeAreaView edges={['right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="tab-work">
      <TopAppBar
        title={t('tabs.work')}
        actions={
          <>
            <SearchButton />
            <SettingsButton />
          </>
        }
      />
      <ScrollView contentContainerStyle={[wide ? styles.wideContent : styles.content, { paddingBottom: listBottom }]} showsVerticalScrollIndicator={false} testID="work-hub">
        <Group title={t('work.meetings')} modules={meetings} wide={wide} />
        {attendance.length ? <Group title={t('work.attendance')} modules={attendance} wide={wide} /> : null}
        <Group title={t('work.filesAndData')} modules={data} wide={wide} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingHorizontal: space.lg, paddingTop: space.lg, gap: space.xl, width: '100%', maxWidth: readableWidth, alignSelf: 'center' },
  group: { gap: space.x10 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -space.xs, rowGap: space.lg },
  tile: { width: '25%', minHeight: 76, alignItems: 'center', gap: space.x6, paddingHorizontal: space.xs },
  glyph: { width: 52, height: 52, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -6, right: -6, minWidth: 18, minHeight: 18, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xs },
  label: { textAlign: 'center' },
  wideContent: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xxxl, rowGap: space.xxxl, padding: space.xxl },
  wideGroup: { gap: space.md },
  wideTiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  wideTile: { width: 132, minHeight: 86, alignItems: 'center', gap: space.sm },
  wideGlyph: { width: 60, height: 60 },
});
