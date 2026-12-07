import { useRouter } from 'expo-router';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useResource } from '../../api/resource';
import { useCan } from '../../auth/useAccess';
import { useLargeText, useOneLineUntilScaled } from '../../layout/windowClass';
import { radius, space, stroke, touch, useTheme } from '../../theme';
import { Icon } from '../../ui/icons';
import { Pressable } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { attendanceAbsent, isCurrent, readToday, todayPath, type Today } from './api';
import { band, clockOf, shiftClock } from './format';

export function useAttendanceToday(enabled = true) {
  const team = useCan('team');
  const today = useResource<Today>(team && enabled ? todayPath : null, readToday, 30_000, true);
  const answered = today.data !== undefined || today.error !== undefined;
  return { ...today, data: today.data && isCurrent(today.data) ? today.data : undefined, offered: answered && !attendanceAbsent(today.error) };
}

export type CardView = { tone: 'warn' | 'ok'; icon: 'clock' | 'check' | 'timeEdit'; title: string; detail: string | null };

export function cardView(today: Today, t: TFunction, locale: string): CardView {
  const shift = today.shift ? t('attendance.cardShift', { name: today.shift.name || t('attendance.shift'), start: shiftClock(today.shift.start, locale) }) : null;
  const site = today.sites.length === 1 ? today.sites[0].name : null;
  const pending = today.corrections[0];
  if (pending) {
    return { tone: 'warn', icon: 'timeEdit', title: t('attendance.cardPending'), detail: t(pending.direction === 'in' ? 'attendance.pendingIn' : 'attendance.pendingOut', { time: clockOf(pending.requestedAt, today.tz, locale) }) };
  }
  const open = today.today.find((one) => !one.checkOut);
  if (open) {
    return {
      tone: 'ok',
      icon: 'check',
      title: t('attendance.cardIn', { time: clockOf(open.checkIn, today.tz, locale) }),
      detail: today.shift ? t('attendance.cardOutAt', { time: shiftClock(today.shift.end, locale) }) : site,
    };
  }
  const last = today.today[today.today.length - 1];
  if (last?.checkOut) return { tone: 'ok', icon: 'check', title: t('attendance.cardOut', { time: clockOf(last.checkOut, today.tz, locale) }), detail: [shift, site].filter(Boolean).join(' · ') || null };
  return { tone: 'warn', icon: 'clock', title: t('attendance.cardNotIn'), detail: [shift, site].filter(Boolean).join(' · ') || null };
}

export function AttendanceCard({ today }: { today: Today }) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const lines = useOneLineUntilScaled();
  const stacked = useLargeText();
  const view = cardView(today, t, i18n.language);
  const look = band(colors, view.tone);
  const open = () => router.push('/attendance');
  return (
    <View style={[styles.card, stacked && styles.stacked, { backgroundColor: colors.surface, borderColor: colors.line }]} testID="home-attendance">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[view.title, view.detail].filter(Boolean).join(', ')}
        onPress={open}
        style={({ pressed }) => [styles.main, pressed && { backgroundColor: colors.surface2 }]}
        testID="home-attendance-open">
        <View style={[styles.tile, { backgroundColor: look.fill }]}>
          <Icon name={view.icon} size={22} color={look.ink} />
        </View>
        <View style={styles.text}>
          <Text variant="row" numberOfLines={stacked ? undefined : lines} testID="home-attendance-title">
            {view.title}
          </Text>
          {view.detail ? (
            <Text variant="footnote" tone="inkSoft" numberOfLines={stacked ? undefined : lines}>
              {view.detail}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t(today.next === 'in' ? 'attendance.checkIn' : 'attendance.checkOut')}
        onPress={open}
        hitSlop={{ top: 2, bottom: 2 }}
        style={({ pressed }) => [styles.button, stacked && styles.buttonBelow, { backgroundColor: colors.primary, opacity: pressed ? 0.88 : 1 }]}
        testID="home-attendance-punch">
        <Text variant="button" maxFontSizeMultiplier={1.3} style={{ color: colors.onPrimary }}>
          {t('attendance.cardAction')}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.card, borderWidth: stroke.thin, overflow: 'hidden', paddingRight: space.md },
  stacked: { flexDirection: 'column', alignItems: 'stretch', paddingRight: 0 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.x10, paddingLeft: space.md, paddingRight: space.md, minHeight: 64 },
  tile: { width: 40, height: 40, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
  button: { minHeight: 44, minWidth: 64, paddingHorizontal: space.x18, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' },
  buttonBelow: { minHeight: touch.min, marginHorizontal: space.md, marginBottom: space.md },
});
