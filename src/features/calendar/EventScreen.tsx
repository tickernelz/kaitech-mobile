import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { invalidate, update, useResource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { useLanguage } from '../../i18n';
import { intlLocale } from '../../i18n/language';
import { readableWidth } from '../../layout/windowClass';
import { radius, space, stroke, useTheme } from '../../theme';
import { Chip, Segmented, StateView, useErrorText } from '../../ui/Blocks';
import { Button } from '../../ui/Button';
import { notify } from '../../ui/dialog';
import { Icon, type IconName } from '../../ui/icons';
import { useBottomInset } from '../../ui/insets';
import { PushHeader } from '../../ui/PushHeader';
import { Text } from '../../ui/Text';
import { rememberProgramme } from '../discovery/store';
import { answerEvent, eventPath, readEvent, type Answer, type EventDetail } from './api';
import { localStamp } from './time';
import { dateFormat } from '../../i18n/intlCache';

type Reply = Exclude<Answer, 'needsAction'>;
const replies: Reply[] = ['accepted', 'tentative', 'declined'];
const answerTone: Record<Answer, 'ok' | 'warn' | 'danger' | 'neutral'> = { accepted: 'ok', tentative: 'warn', declined: 'danger', needsAction: 'neutral' };

export function whenText(event: Pick<EventDetail, 'start' | 'stop' | 'allDay'>, zone: string, locale: string): string {
  const startStamp = event.allDay ? event.start : localStamp(zone, event.start);
  const stopStamp = event.allDay ? event.stop : localStamp(zone, event.stop);
  const day = dateFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  const first = day.format(new Date(`${startStamp.slice(0, 10)}T00:00:00Z`));
  const last = day.format(new Date(`${stopStamp.slice(0, 10)}T00:00:00Z`));
  if (event.allDay) return first === last ? first : `${first} – ${last}`;
  const clock = (stamp: string) => stamp.slice(11, 16).replace(':', '.');
  return first === last ? `${first}, ${clock(startStamp)}–${clock(stopStamp)}` : `${first} ${clock(startStamp)} – ${last} ${clock(stopStamp)}`;
}

function Fact({ icon, text, testID }: { icon: IconName; text: string; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.fact} testID={testID}>
      <Icon name={icon} size={20} color={colors.inkSoft} />
      <Text variant="body" style={styles.flex}>
        {text}
      </Text>
    </View>
  );
}

export function EventScreen({ id, zone }: { id: number; zone: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { active } = useSession();
  const { language } = useLanguage();
  const locale = intlLocale(language);
  const errorText = useErrorText();
  const event = useResource(eventPath(id), (account) => readEvent(account, id));
  const [busy, setBusy] = useState<Reply | null>(null);
  const bottom = useBottomInset(space.xxl);
  const data = event.data;

  const reply = async (answer: Reply) => {
    if (!active || !data || busy) return;
    setBusy(answer);
    try {
      const next = await answerEvent(active, id, answer);
      update<EventDetail>(`${active.id}:${eventPath(id)}`, () => next);
      invalidate(`${active.id}:calendar.`);
    } catch (error) {
      notify(errorText(error));
    } finally {
      setBusy(null);
    }
  };

  const record = () => {
    if (!active || !data?.meetingId) return;
    if (data.engagementId) rememberProgramme(active.id, data.engagementId);
    router.push({ pathname: '/mom/new', params: { meeting: String(data.meetingId) } });
  };

  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="calendar-event">
      <PushHeader title={t('calendar.event')} />
      {!data ? (
        <StateView loading={event.loading} error={event.error} onRetry={() => void event.refresh()} testID="calendar-event" />
      ) : (
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: bottom }]}>
          <Text variant="hero" accessibilityRole="header" testID="calendar-event-title">
            {data.title}
          </Text>
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            <Fact icon="clock" text={whenText(data, zone, locale)} testID="calendar-event-when" />
            {data.location ? <Fact icon="location" text={data.location} /> : null}
            {data.organizer ? <Fact icon="contact" text={t('calendar.organizer', { name: data.organizer.name })} /> : null}
          </View>
          {data.myAnswer ? (
            <View style={styles.block}>
              <Text variant="headline" accessibilityRole="header">
                {t('calendar.yourAnswer')}
              </Text>
              <Segmented options={replies.map((value) => ({ value, label: busy === value ? t('calendar.saving') : t(`calendar.answer.${value}`) }))} value={(data.myAnswer === 'needsAction' ? '' : data.myAnswer) as Reply} onChange={(value) => void reply(value)} testID="calendar-answer" />
            </View>
          ) : null}
          {data.canRecord ? <Button kind="secondary" icon="mic" label={t('calendar.recordMeeting')} onPress={record} testID="calendar-event-record" /> : null}
          {data.videocallUrl ? <Button kind="outline" icon="video" label={t('calendar.joinVideo')} onPress={() => void Linking.openURL(data.videocallUrl as string)} testID="calendar-event-call" /> : null}
          {data.description ? (
            <View style={styles.block}>
              <Text variant="headline" accessibilityRole="header">
                {t('calendar.notes')}
              </Text>
              <Text variant="body" selectable testID="calendar-event-notes">
                {data.description}
              </Text>
            </View>
          ) : null}
          <View style={styles.block}>
            <Text variant="headline" accessibilityRole="header">
              {t('calendar.attendees', { count: data.attendees.length })}
            </Text>
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
              {data.attendees.map((person, index) => (
                <View key={person.partnerId} style={[styles.person, index > 0 && { borderTopWidth: stroke.thin, borderTopColor: colors.line }]} testID={`calendar-attendee-${person.partnerId}`}>
                  <Text variant="row" numberOfLines={2} style={styles.flex}>
                    {person.name}
                  </Text>
                  <Chip label={t(`calendar.answer.${person.answer}`)} tone={answerTone[person.answer]} />
                </View>
              ))}
            </View>
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1 },
  content: { padding: space.lg, gap: space.lg, width: '100%', maxWidth: readableWidth, alignSelf: 'center' },
  card: { borderRadius: radius.card, borderWidth: stroke.thin, overflow: 'hidden' },
  fact: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48, paddingHorizontal: space.md, paddingVertical: space.sm },
  block: { gap: space.sm },
  person: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingHorizontal: space.md, paddingVertical: space.sm },
});
