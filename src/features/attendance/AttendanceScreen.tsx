import { useFocusEffect, useRouter } from 'expo-router';
import type { TFunction } from 'i18next';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, BackHandler, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError } from '../../api/odoo';
import { invalidate, useResource } from '../../api/resource';
import type { Account } from '../../auth/oauth';
import { useSession } from '../../auth/session';
import { useInRail } from '../../layout/railContext';
import { paneWidth, useWindowClass } from '../../layout/windowClass';
import { radius, space, stroke, useTheme } from '../../theme';
import { Chip, StateView, useErrorText } from '../../ui/Blocks';
import { Button } from '../../ui/Button';
import { confirm, inform } from '../../ui/dialog';
import { haptic } from '../../ui/haptic';
import { Icon } from '../../ui/icons';
import { IconButton } from '../../ui/IconButton';
import { Pressable } from '../../ui/Pressable';
import { PushHeader } from '../../ui/PushHeader';
import { Refresh } from '../../ui/Refresh';
import { Text } from '../../ui/Text';
import { showNotice } from '../../ui/undo';
import { openLocationSettings } from '../chat/places';
import { employeeMissing, locate, readToday, todayPath, withdrawCorrection, type Correction, type Located, type Position, type Today } from './api';
import { useServerNow } from './clock';
import { CorrectionSheet } from './CorrectionSheet';
import { band, clockAt, clockOf, dayMark, distance, longDay, shiftClock, weekday } from './format';
import { ActionBar, DataRow, Group, InfoNote, RoundMark, rowStyles, TileRow } from './parts';
import { warmFaceCheck } from './face';
import { WeekPane } from './WeekPane';
import { readFix } from './position';
import { holdCheck, markRecorded, pendingCheck, useRecorded, type Recorded } from './store';

export type Spot =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'denied' }
  | { kind: 'off' }
  | { kind: 'failed'; error?: unknown }
  | { kind: 'noSite'; position: Position }
  | { kind: 'located'; located: Located; position: Position };

type Blocked = Exclude<Spot, { kind: 'idle' } | { kind: 'checking' } | { kind: 'failed' }>;

const tokenMarginMs = 15_000;

export function AttendanceScreen() {
  const { t, i18n } = useTranslation();
  const { active } = useSession();
  const router = useRouter();
  const { colors } = useTheme();
  const inRail = useInRail();
  const wide = useWindowClass().windowClass === 'expanded';
  const today = useResource<Today>(todayPath, readToday, 30_000, true);
  const recorded = useRecorded(active?.id ?? null);
  const [spot, setSpot] = useState<Spot>({ kind: 'idle' });
  const [blocked, setBlocked] = useState<Blocked | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const errorText = useErrorText();
  const data = today.data;
  const checked = useRef(false);
  const shown = useRef(false);

  useEffect(() => () => markRecorded(null), []);

  useFocusEffect(
    useCallback(() => {
      shown.current = true;
      return () => {
        shown.current = false;
      };
    }, []),
  );

  useFocusEffect(
    useCallback(() => {
      if (!blocked || recorded) return undefined;
      const handler = BackHandler.addEventListener('hardwareBackPress', () => {
        setBlocked(null);
        return true;
      });
      return () => handler.remove();
    }, [blocked, recorded]),
  );

  const check = useCallback(
    async (account: Account, ask: boolean): Promise<Spot> => {
      setSpot({ kind: 'checking' });
      const fix = await readFix(ask);
      if (fix.kind !== 'fix') {
        const next: Spot = fix.kind === 'denied' && !ask ? { kind: 'idle' } : { kind: fix.kind };
        setSpot(next);
        return next;
      }
      try {
        const located = await locate(account, fix.position);
        if (located.token) {
          holdCheck({ account: account.id, token: located.token, direction: located.direction, site: located.site, distance: located.distance, until: Date.now() + located.expiresIn * 1000 - tokenMarginMs });
          warmFaceCheck();
        }
        const next: Spot = { kind: 'located', located, position: fix.position };
        setSpot(next);
        return next;
      } catch (error) {
        const next: Spot = error instanceof ApiError && error.code === 'no_site' ? { kind: 'noSite', position: fix.position } : { kind: 'failed', error };
        setSpot(next);
        return next;
      }
    },
    [],
  );

  useFocusEffect(
    useCallback(() => {
      if (!active || !data || checked.current) return;
      checked.current = true;
      void check(active, false);
    }, [active, data, check]),
  );

  const start = async () => {
    if (!active || !data || busy) return;
    setBusy(true);
    haptic.tick();
    try {
      const reusable = spot.kind === 'located' && spot.located.verdict === 'inside' && spot.located.direction === data.next && pendingCheck(active.id);
      const found = reusable ? spot : await check(active, true);
      if (!shown.current) return;
      if (found.kind === 'located' && found.located.verdict === 'inside' && found.located.direction === data.next && pendingCheck(active.id)) {
        router.push('/attendance/photo');
        return;
      }
      if (found.kind === 'located' && found.located.direction !== data.next) {
        void today.refresh();
        return;
      }
      if (found.kind === 'failed') {
        haptic.error();
        await inform({ title: t('attendance.locateFailed'), body: found.error === undefined ? t('attendance.place.failed') : errorText(found.error), testID: 'attendance-locate-failed' });
        return;
      }
      if (found.kind === 'denied' || found.kind === 'off' || found.kind === 'noSite' || found.kind === 'located') {
        haptic.error();
        setBlocked(found);
      }
    } finally {
      setBusy(false);
    }
  };

  const withdraw = async (correction: Correction) => {
    if (!active) return;
    const go = await confirm({
      title: t('attendance.withdrawTitle'),
      body: t('attendance.withdrawBody'),
      confirm: t('attendance.withdraw'),
      cancel: t('attendance.keep'),
      danger: true,
      testID: 'attendance-withdraw-dialog',
    });
    if (!go) return;
    try {
      await withdrawCorrection(active, correction.id);
      showNotice(t('attendance.withdrawn'));
    } catch (error) {
      haptic.error();
      await inform({ title: t('attendance.withdrawFailed'), body: errorText(error), testID: 'attendance-withdraw-failed' });
    } finally {
      invalidate(`${active.id}:attendance.`);
      void today.refresh();
    }
  };

  const sent = (correction: Correction) => {
    if (!active) return;
    setAsking(false);
    setBlocked(null);
    haptic.send();
    const names = correction.approvers.map((one) => one.name).join(', ');
    showNotice(names ? t('attendance.correctionSentTo', { names }) : t('attendance.correctionSent'));
    invalidate(`${active.id}:attendance.`);
    void today.refresh();
  };

  const subtitle = data ? longDay(data.date, i18n.language) : undefined;
  const split = wide && !recorded && !blocked;
  const header = (
    <PushHeader
      title={t('attendance.title')}
      subtitle={subtitle}
      back={!!(blocked && !recorded) || !inRail}
      onBack={blocked && !recorded ? () => setBlocked(null) : undefined}
      fallback="/home"
      actions={split ? undefined : <IconButton icon="history" label={t('attendance.history')} color={colors.onSpine} onPress={() => router.push('/attendance/history')} testID="attendance-history" />}
      testID="attendance-header"
    />
  );

  if (!data) {
    const missing = employeeMissing(today.error);
    return (
      <SafeAreaView edges={['left', 'right']} style={[rowStyles.fill, { backgroundColor: colors.canvas }]} testID="attendance">
        {header}
        <StateView
          loading={!missing && (today.loading || today.error === undefined)}
          error={missing ? undefined : today.error}
          empty={missing ? { title: t('discovery.errors.employee_missing'), icon: 'fingerprint' } : undefined}
          onRetry={() => void today.refresh()}
          testID="attendance"
        />
      </SafeAreaView>
    );
  }

  const correcting =
    asking && blocked ? (
      <CorrectionSheet direction={data.next} today={data} position={blocked.kind === 'located' || blocked.kind === 'noSite' ? blocked.position : null} onClose={() => setAsking(false)} onSent={sent} />
    ) : null;

  if (split) {
    return (
      <SafeAreaView edges={['left', 'right']} style={[rowStyles.fill, styles.row, { backgroundColor: colors.canvas }]} testID="attendance">
        <View style={[styles.punchPane, { width: paneWidth.attendance, backgroundColor: colors.surface, borderColor: colors.line }]} testID="attendance-punch-pane">
          {header}
          <ScrollView contentContainerStyle={styles.punchBody} refreshControl={<Refresh onRefresh={today.refresh} />} showsVerticalScrollIndicator={false}>
            <Punch today={data} busy={busy} onStart={() => void start()} large />
          </ScrollView>
        </View>
        <WeekPane today={data} facts={<TodayFacts today={data} spot={spot} onCheck={() => active && void check(active, true)} onWithdraw={(one) => void withdraw(one)} />} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['left', 'right']} style={[rowStyles.fill, { backgroundColor: colors.canvas }]} testID="attendance">
      {header}
      {recorded ? (
        <RecordedView recorded={recorded} today={data} onDone={() => router.navigate('/home')} />
      ) : blocked ? (
        <BlockedView blocked={blocked} today={data} busy={busy} onRetry={() => void start()} onCorrect={() => setAsking(true)} />
      ) : (
        <ReadyView today={data} spot={spot} busy={busy} onStart={() => void start()} onCheck={() => active && void check(active, true)} onWithdraw={(one) => void withdraw(one)} onRefresh={today.refresh} />
      )}
      {correcting}
    </SafeAreaView>
  );
}

function ReadyView({
  today,
  spot,
  busy,
  onStart,
  onCheck,
  onWithdraw,
  onRefresh,
}: {
  today: Today;
  spot: Spot;
  busy: boolean;
  onStart: () => void;
  onCheck: () => void;
  onWithdraw: (correction: Correction) => void;
  onRefresh: () => Promise<void>;
}) {
  return (
    <ScrollView contentContainerStyle={rowStyles.content} refreshControl={<Refresh onRefresh={onRefresh} />} showsVerticalScrollIndicator={false} testID="attendance-ready">
      <Punch today={today} busy={busy} onStart={onStart} />
      <TodayFacts today={today} spot={spot} onCheck={onCheck} onWithdraw={onWithdraw} />
      <Week today={today} />
    </ScrollView>
  );
}

function Punch({ today, busy, onStart, large = false }: { today: Today; busy: boolean; onStart: () => void; large?: boolean }) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const { colors } = useTheme();
  const now = useServerNow(today.skewMs);
  const action = t(today.next === 'in' ? 'attendance.checkIn' : 'attendance.checkOut');
  return (
    <>
      <View style={styles.clock} accessible accessibilityLabel={`${t('attendance.serverTime')}, ${clockAt(now, today.tz, locale)}`}>
        <Text variant="timer" maxFontSizeMultiplier={1.2} style={styles.tnum} testID="attendance-clock">
          {clockAt(now, today.tz, locale)}
        </Text>
        <Text variant="footnote" tone="inkSoft">
          {t('attendance.serverTime')}
        </Text>
      </View>
      <View style={styles.ringRow}>
        <View style={[styles.ring, large && styles.ringLarge, { backgroundColor: colors.select }]} testID="attendance-ring">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={action}
            accessibilityHint={t('attendance.photoNext')}
            accessibilityState={{ busy }}
            disabled={busy}
            onPress={onStart}
            style={({ pressed }) => [styles.punch, large && styles.punchLarge, { backgroundColor: colors.primary, opacity: pressed ? 0.88 : 1 }]}
            testID="attendance-punch">
            {busy ? <ActivityIndicator color={colors.onPrimary} size="large" /> : <Icon name="fingerprint" size={48} color={colors.onPrimary} />}
            <Text variant="headline" maxFontSizeMultiplier={1.3} numberOfLines={2} style={[styles.center, { color: colors.onPrimary }]}>
              {action}
            </Text>
            <Text variant="footnote" maxFontSizeMultiplier={1.3} numberOfLines={2} style={[styles.center, { color: colors.onPrimary }]}>
              {t('attendance.photoNext')}
            </Text>
          </Pressable>
        </View>
      </View>
    </>
  );
}

function TodayFacts({ today, spot, onCheck, onWithdraw }: { today: Today; spot: Spot; onCheck: () => void; onWithdraw: (correction: Correction) => void }) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const open = today.next === 'out' ? today.today.find((one) => !one.checkOut) ?? null : null;
  const place = spotRow(spot, t, locale);
  return (
    <Group testID="attendance-facts">
      <TileRow first icon={place.icon} tone={place.tone} title={place.title} detail={place.detail} busy={spot.kind === 'checking'} onPress={spot.kind === 'checking' ? undefined : spot.kind === 'off' ? openLocationSettings : onCheck} testID="attendance-place" />
      {today.shift ? (
        <TileRow
          icon="clock"
          tone="neutral"
          title={today.shift.name || t('attendance.shift')}
          detail={t('attendance.shiftHours', { start: shiftClock(today.shift.start, locale), end: shiftClock(today.shift.end, locale), minutes: today.shift.tolerance })}
          testID="attendance-shift"
        />
      ) : null}
      {open ? (
        <TileRow
          icon="checkIn"
          tone="ok"
          title={t('attendance.checkedInAt', { time: clockOf(open.checkIn, today.tz, locale) })}
          detail={open.inSite ? [open.inSite.name, open.inDistance === null ? null : distance(open.inDistance, locale)].filter(Boolean).join(' · ') : null}
          testID="attendance-open"
        />
      ) : null}
      {today.corrections.map((correction) => (
        <TileRow
          key={correction.id}
          icon="timeEdit"
          tone="warn"
          title={t(correction.direction === 'in' ? 'attendance.pendingIn' : 'attendance.pendingOut', { time: clockOf(correction.requestedAt, today.tz, locale) })}
          detail={correction.approvers.length ? t('attendance.waitingFor', { names: correction.approvers.map((one) => one.name).join(', ') }) : t('attendance.waitingReview')}
          hint={t('attendance.withdrawHint')}
          onPress={() => onWithdraw(correction)}
          testID={`attendance-correction-${correction.id}`}
        />
      ))}
    </Group>
  );
}

function Week({ today }: { today: Today }) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const days = today.week.filter((day) => day.status !== 'off' || day.date === today.date);
  if (!days.length) return null;
  return (
    <View style={[styles.week, { backgroundColor: colors.surface, borderColor: colors.line }]} accessibilityRole="summary" testID="attendance-week">
      {days.map((day) => {
        const isToday = day.date === today.date;
        const mark = dayMark[day.status];
        const blank = isToday && (day.status === 'upcoming' || day.status === 'absent');
        const look = blank ? { fill: colors.select, ink: colors.selectInk } : band(colors, mark.tone);
        const label = [weekday(day.date, i18n.language), isToday ? t('attendance.today') : null, day.status === 'upcoming' || blank ? null : t(`attendance.status.${day.status}`)].filter(Boolean).join(', ');
        return (
          <View key={day.date} style={styles.day} accessible accessibilityLabel={label} testID={`attendance-day-${day.date}`}>
            <Text variant="footnote" tone="inkSoft" maxFontSizeMultiplier={1.3}>
              {weekday(day.date, i18n.language)}
            </Text>
            <View style={[styles.dayMark, { backgroundColor: look.fill }]}>{!blank && mark.icon ? <Icon name={mark.icon} size={18} color={look.ink} /> : null}</View>
          </View>
        );
      })}
    </View>
  );
}

type Translate = TFunction;

export function spotRow(spot: Spot, t: Translate, locale: string): { icon: 'location' | 'locationOff'; tone: 'ok' | 'warn' | 'danger' | 'neutral'; title: string; detail: string } {
  switch (spot.kind) {
    case 'idle':
      return { icon: 'location', tone: 'neutral', title: t('attendance.place.idle'), detail: t('attendance.place.idleDetail') };
    case 'checking':
      return { icon: 'location', tone: 'neutral', title: t('attendance.place.checking'), detail: t('attendance.place.checkingDetail') };
    case 'denied':
      return { icon: 'locationOff', tone: 'warn', title: t('attendance.place.denied'), detail: t('attendance.place.deniedDetail') };
    case 'off':
      return { icon: 'locationOff', tone: 'warn', title: t('attendance.place.off'), detail: t('attendance.place.offDetail') };
    case 'failed':
      return { icon: 'locationOff', tone: 'warn', title: t('attendance.place.failed'), detail: t('attendance.place.retryDetail') };
    case 'noSite':
      return { icon: 'locationOff', tone: 'neutral', title: t('attendance.place.noSite'), detail: t('attendance.place.noSiteDetail') };
    case 'located': {
      const { located } = spot;
      const site = located.site?.name ?? '';
      if (located.verdict === 'inside') return { icon: 'location', tone: 'ok', title: t('attendance.place.inside'), detail: t('attendance.place.insideDetail', { site, distance: distance(located.distance, locale) }) };
      if (located.verdict === 'outside') return { icon: 'locationOff', tone: 'danger', title: t('attendance.place.outside'), detail: t('attendance.place.outsideDetail', { site, distance: distance(located.distance, locale) }) };
      if (located.verdict === 'mocked') return { icon: 'locationOff', tone: 'danger', title: t('attendance.place.mocked'), detail: t('attendance.place.mockedDetail') };
      if (located.verdict === 'stale') return { icon: 'locationOff', tone: 'warn', title: t('attendance.place.stale'), detail: t('attendance.place.retryDetail') };
      return { icon: 'locationOff', tone: 'warn', title: t('attendance.place.inaccurate'), detail: t('attendance.place.accuracy', { accuracy: distance(located.accuracy, locale) }) };
    }
  }
}

function blockedText(blocked: Blocked, t: Translate, locale: string): { title: string; body: string } {
  if (blocked.kind === 'denied') return { title: t('attendance.blocked.denied'), body: t('attendance.blocked.deniedBody') };
  if (blocked.kind === 'off') return { title: t('attendance.blocked.off'), body: t('attendance.blocked.offBody') };
  if (blocked.kind === 'noSite') return { title: t('attendance.blocked.noSite'), body: t('attendance.blocked.noSiteBody') };
  const { located } = blocked;
  const site = located.site?.name ?? '';
  if (located.verdict === 'mocked') return { title: t('attendance.blocked.mocked'), body: t('attendance.blocked.mockedBody') };
  if (located.verdict === 'stale') return { title: t('attendance.blocked.stale'), body: t('attendance.blocked.staleBody') };
  if (located.verdict === 'inaccurate') return { title: t('attendance.blocked.inaccurate'), body: t('attendance.blocked.inaccurateBody', { accuracy: distance(located.accuracy, locale) }) };
  return {
    title: t('attendance.blocked.outside'),
    body: t('attendance.blocked.outsideBody', { distance: distance(located.distance, locale), site, radius: distance(located.radius, locale) }),
  };
}

function BlockedView({ blocked, today, busy, onRetry, onCorrect }: { blocked: Blocked; today: Today; busy: boolean; onRetry: () => void; onCorrect: () => void }) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const now = useServerNow(today.skewMs);
  const words = blockedText(blocked, t, locale);
  const located = blocked.kind === 'located' ? blocked.located : null;
  const position = blocked.kind === 'located' || blocked.kind === 'noSite' ? blocked.position : null;
  const rows = [
    { key: 'time', label: t('attendance.time'), value: located?.serverTime ? clockOf(located.serverTime, today.tz, locale) : clockAt(now, today.tz, locale) },
    ...(located?.site ? [{ key: 'site', label: t('attendance.nearest'), value: located.site.name }] : []),
    ...(position ? [{ key: 'accuracy', label: t('attendance.accuracy'), value: distance(position.accuracy, locale) }] : []),
  ];
  return (
    <>
      <ScrollView contentContainerStyle={rowStyles.content} showsVerticalScrollIndicator={false} testID="attendance-blocked">
        <View style={styles.message}>
          <RoundMark icon="locationOff" tone="danger" size={72} glyph={32} />
          <Text variant="hero" accessibilityRole="header" style={styles.center} testID="attendance-blocked-title">
            {words.title}
          </Text>
          <Text variant="body" tone="inkSoft" style={styles.center}>
            {words.body}
          </Text>
        </View>
        <Group testID="attendance-blocked-facts">
          {rows.map((row, index) => (
            <DataRow key={row.key} first={index === 0} label={row.label} value={row.value} testID={`attendance-blocked-${row.key}`} />
          ))}
        </Group>
        <InfoNote text={t('attendance.correctionNote')} />
      </ScrollView>
      <ActionBar testID="attendance-blocked-actions">
        {blocked.kind === 'off' ? (
          <Button kind="outline" label={t('attendance.turnOnLocation')} onPress={openLocationSettings} testID="attendance-location-settings" />
        ) : (
          <Button kind="outline" label={t('attendance.retry')} busy={busy} onPress={onRetry} testID="attendance-retry" />
        )}
        <Button label={t('attendance.askCorrection')} onPress={onCorrect} style={rowStyles.fill} testID="attendance-ask-correction" />
      </ActionBar>
    </>
  );
}

function RecordedView({ recorded, today, onDone }: { recorded: Recorded; today: Today; onDone: () => void }) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const { attendance, direction } = recorded;
  const stampOf = direction === 'in' ? attendance.checkIn : attendance.checkOut ?? attendance.checkIn;
  const site = direction === 'in' ? attendance.inSite : attendance.outSite;
  const away = direction === 'in' ? attendance.inDistance : attendance.outDistance;
  const late = direction === 'in' && attendance.lateMinutes > 0;
  const rows = [
    ...(site ? [{ key: 'site', label: t('attendance.place.label'), value: [site.name, away === null ? null : distance(away, locale)].filter(Boolean).join(' · ') }] : []),
    ...(today.shift ? [{ key: 'shift', label: t('attendance.shift'), value: t('attendance.shiftSpan', { name: today.shift.name || t('attendance.shift'), start: shiftClock(today.shift.start, locale), end: shiftClock(today.shift.end, locale) }) }] : []),
    ...(direction === 'in' && today.shift ? [{ key: 'leave', label: t('attendance.earliestOut'), value: shiftClock(today.shift.end, locale) }] : []),
    ...(direction === 'out' ? [{ key: 'worked', label: t('attendance.worked'), value: t('attendance.hours', { hours: new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(attendance.workedHours) }) }] : []),
  ];
  return (
    <>
      <ScrollView contentContainerStyle={rowStyles.content} showsVerticalScrollIndicator={false} testID="attendance-recorded">
        <View style={styles.result}>
          <RoundMark icon="check" tone="ok" size={84} glyph={48} />
          <Text variant="hero" accessibilityRole="header" style={styles.center} testID="attendance-recorded-title">
            {t(direction === 'in' ? 'attendance.recordedIn' : 'attendance.recordedOut')}
          </Text>
          <Text variant="timer" maxFontSizeMultiplier={1.2} style={styles.tnum}>
            {clockOf(stampOf, today.tz, locale)}
          </Text>
          {direction === 'in' ? <Chip label={late ? t('attendance.lateBy', { count: attendance.lateMinutes }) : t('attendance.status.present')} tone={late ? 'warn' : 'ok'} /> : null}
        </View>
        {rows.length ? (
          <Group testID="attendance-recorded-facts">
            {rows.map((row, index) => (
              <DataRow key={row.key} first={index === 0} label={row.label} value={row.value} testID={`attendance-recorded-${row.key}`} />
            ))}
          </Group>
        ) : null}
      </ScrollView>
      <ActionBar>
        <Button kind="secondary" label={t('attendance.backHome')} onPress={onDone} style={rowStyles.fill} testID="attendance-done" />
      </ActionBar>
    </>
  );
}


const styles = StyleSheet.create({
  clock: { alignItems: 'center' },
  tnum: { fontVariant: ['tabular-nums'] },
  ringRow: { alignItems: 'center' },
  ring: { width: 208, height: 208, borderRadius: 104, alignItems: 'center', justifyContent: 'center' },
  ringLarge: { width: 236, height: 236, borderRadius: 118 },
  punch: { width: 176, height: 176, borderRadius: 88, alignItems: 'center', justifyContent: 'center', gap: space.x6, paddingHorizontal: space.lg },
  punchLarge: { width: 200, height: 200, borderRadius: 100 },
  row: { flexDirection: 'row' },
  punchPane: { borderRightWidth: stroke.thin },
  punchBody: { flexGrow: 1, justifyContent: 'center', gap: space.x14, padding: space.lg },
  center: { textAlign: 'center' },
  week: { flexDirection: 'row', borderRadius: radius.card, borderWidth: stroke.thin, paddingVertical: space.md, paddingHorizontal: space.sm },
  day: { flex: 1, alignItems: 'center', gap: space.x6 },
  dayMark: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  message: { alignItems: 'center', gap: space.x10, paddingTop: space.x20, paddingHorizontal: space.sm, paddingBottom: space.md },
  result: { alignItems: 'center', gap: space.sm, paddingTop: space.xl, paddingHorizontal: space.sm, paddingBottom: space.lg },
});
