import { randomUUID } from 'expo-crypto';
import * as DocumentPicker from 'expo-document-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';
import { Pressable } from '../../ui/Pressable';
import { invalidate, useResource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { radius, space, stroke, useTheme } from '../../theme';
import { Button } from '../../ui/Button';
import { Check, Divider, Row, Section } from '../../ui/List';
import { Screen } from '../../ui/Screen';
import { Switch } from '../../ui/Switch';
import { Text } from '../../ui/Text';
import { TextField } from '../../ui/TextField';
import { PushHeader } from '../../ui/PushHeader';
import { useCurrentProgramme } from '../discovery/Home';
import { Icon } from '../../ui/icons';
import { Segmented, StateView, useErrorText } from '../../ui/Blocks';
import { uploadOptions } from './api';
import { useMomFormat } from './parts';
import { start, type StartResult } from './recorder';
import { importLark } from './records';
import { setUploadWifiOnly, useUploadWifiOnly } from './devicePrefs';
import { adoptPicked, enqueue } from './uploads';

type Mode = 'new' | 'held';

export function clockIn(zone: string, at: Date): string {
  const parts: Record<string, string> = {};
  try {
    const format = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    for (const part of format.formatToParts(at)) parts[part.type] = part.value;
  } catch {
    const two = (value: number) => String(value).padStart(2, '0');
    Object.assign(parts, {
      year: String(at.getFullYear()),
      month: two(at.getMonth() + 1),
      day: two(at.getDate()),
      hour: two(at.getHours()),
      minute: two(at.getMinutes()),
      second: two(at.getSeconds()),
    });
  }
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`;
}

export function SetupScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const format = useMomFormat();
  const { active } = useSession();
  const { list, current } = useCurrentProgramme();
  const programme = current?.id ?? 0;
  const options = useResource(programme ? `mom.options.${programme}` : null, (account) => uploadOptions(account, programme));
  const [mode, setMode] = useState<Mode>('new');
  const [meetingId, setMeetingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [openedAt] = useState(() => new Date());
  const [title, setTitle] = useState('');
  const [consent, setConsent] = useState(false);
  const wifiOnly = useUploadWifiOnly();
  const [problem, setProblem] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<StartResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [lark, setLark] = useState<string | null>(null);
  const errorText = useErrorText();
  const params = useLocalSearchParams<{ start?: string }>();
  const autoPicked = useRef(false);

  const meetings = (options.data?.meetings ?? []).filter((meeting) => !meeting.signed);
  const chosen = mode === 'held' ? meetings.find((meeting) => meeting.id === meetingId) ?? null : null;
  const needsConsent = mode === 'new' || !chosen?.consent;
  const fallbackName = current ? `${current.name} ${format.time(openedAt)}` : '';
  const meetingName = mode === 'new' ? name.trim() || fallbackName : (chosen?.name ?? '');

  const pick = async () => {
    if (!active || !current) return;
    if (!meetingName) return setProblem(t('mom.setup.meeting'));
    if (needsConsent && !consent) return setProblem(t('mom.setup.consentNeeded'));
    setProblem(null);
    const picked = await DocumentPicker.getDocumentAsync({ type: ['audio/*', 'video/*'], copyToCacheDirectory: true, multiple: false });
    const file = picked.canceled ? null : picked.assets[0];
    if (!file) return;
    setBusy(true);
    try {
      const kept = await adoptPicked({ uri: file.uri, name: file.name, mimeType: file.mimeType, size: file.size });
      const now = new Date();
      enqueue({
        key: randomUUID(),
        account: active.id,
        programme: { id: current.id, name: current.name },
        meeting: chosen ? { id: chosen.id, name: chosen.name } : { name: meetingName, heldOn: clockIn(options.data?.zone ?? 'UTC', now) },
        title: title.trim() || file.name.replace(/\.[^.]+$/, '') || meetingName,
        filename: file.name,
        mimetype: file.mimeType || 'application/octet-stream',
        size: kept.size,
        file: kept.file,
        durationMs: 0,
        ...(needsConsent ? { consentNote: t('mom.consentNote', { time: format.time(now) }) } : {}),
        createdAt: now.getTime(),
        etags: {},
        checksums: {},
        state: 'queued',
        attempts: 0,
      });
      router.back();
    } catch {
      setProblem(t('mom.setup.pickFailed'));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (params.start !== 'file' || autoPicked.current || !current || busy) return;
    autoPicked.current = true;
    void pick();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.start, current, busy]);

  const sendLark = async () => {
    if (!active || !current || lark === null) return;
    if (!meetingName) return setProblem(t('mom.setup.meeting'));
    if (needsConsent && !consent) return setProblem(t('mom.setup.consentNeeded'));
    setProblem(null);
    setBusy(true);
    try {
      const now = new Date();
      await importLark(active, {
        programme: current.id,
        url: lark,
        title: title.trim() || meetingName,
        meeting: chosen ? { id: chosen.id } : { name: meetingName, heldOn: clockIn(options.data?.zone ?? 'UTC', now) },
        ...(needsConsent ? { consentNote: t('mom.consentNote', { time: format.time(now) }) } : {}),
      });
      invalidate(`${active.id}:mom.`);
      router.back();
    } catch (error) {
      setProblem(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  const begin = async () => {
    if (!active || !current) return;
    if (!meetingName) return setProblem(t('mom.setup.meeting'));
    if (needsConsent && !consent) return setProblem(t('mom.setup.consentNeeded'));
    setProblem(null);
    setBusy(true);
    const now = new Date();
    const result = await start({
      account: active.id,
      programme: { id: current.id, name: current.name },
      meeting: chosen ? { id: chosen.id, name: chosen.name } : { name: meetingName, heldOn: clockIn(options.data?.zone ?? 'UTC', now) },
      title: title.trim() || meetingName,
      ...(needsConsent ? { consentNote: t('mom.consentNote', { time: format.time(now) }), consentAt: now.getTime() } : {}),
    });
    setBusy(false);
    setOutcome(result);
    if (result === 'started') router.replace('/mom/record');
  };

  if (!current) {
    return (
      <Screen testID="mom-setup" header={<PushHeader title={t('mom.setup.title')} />}>
        <StateView
          loading={list.loading && !list.data}
          error={list.data ? undefined : list.error}
          empty={{ title: t('mom.setup.noProgramme'), icon: 'compass' }}
          onRetry={() => void list.refresh()}
        />
      </Screen>
    );
  }

  return (
    <Screen
      scroll
      testID="mom-setup"
      header={<PushHeader title={t('mom.setup.title')} />}
      footer={
        <>
          {outcome && outcome !== 'started' ? (
            <Text variant="callout" tone="dangerInk" accessibilityRole="alert" testID="setup-outcome">
              {t(`mom.setup.${outcome}`)}
            </Text>
          ) : null}
          {outcome === 'denied' ? <Button kind="secondary" label={t('mom.setup.openSettings')} onPress={() => void Linking.openSettings()} /> : null}
          {problem ? (
            <Text variant="callout" tone="dangerInk" accessibilityRole="alert" testID="setup-problem">
              {problem}
            </Text>
          ) : null}
          {lark === null ? (
            <>
              <Button label={t('mom.setup.start')} onPress={() => void begin()} busy={busy} testID="setup-start" />
              <Button kind="plain" label={t('mom.setup.uploadFile')} onPress={() => void pick()} disabled={busy} testID="setup-upload-file" />
              <Button kind="plain" label={t('mom.setup.larkLink')} onPress={() => setLark('')} disabled={busy} testID="setup-lark" />
            </>
          ) : (
            <>
              <TextField label={t('mom.setup.larkUrl')} value={lark} onChangeText={setLark} autoCapitalize="none" autoCorrect={false} keyboardType="url" testID="setup-lark-url" />
              <Button label={t('mom.setup.larkSend')} onPress={() => void sendLark()} disabled={!lark.trim()} busy={busy} testID="setup-lark-send" />
              <Button kind="plain" label={t('mom.recorder.cancel')} onPress={() => setLark(null)} disabled={busy} />
            </>
          )}
        </>
      }>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('mom.setup.programme')}: ${current.name}`}
        onPress={() => router.push('/program/pick')}
        testID="setup-programme"
        style={({ pressed }) => [styles.field, { backgroundColor: pressed ? colors.surface2 : colors.surface, borderColor: colors.line }]}>
        <View style={styles.fieldText}>
          <Text variant="label" tone="inkSoft">
            {t('mom.setup.programme')}
          </Text>
          <Text variant="bodyStrong" numberOfLines={2}>
            {current.name}
          </Text>
        </View>
        <Icon name="chevronDown" size={20} color={colors.inkSoft} />
      </Pressable>
      <View style={styles.group}>
        <Text variant="label" tone="inkSoft">
          {t('mom.setup.meeting')}
        </Text>
        <Segmented
          value={mode}
          onChange={(next) => {
            setMode(next);
            setProblem(null);
          }}
          options={[
            { value: 'new', label: t('mom.setup.newMeeting') },
            { value: 'held', label: t('mom.setup.heldMeeting') },
          ]}
          inset={space.xl}
          testID="setup-mode"
        />
      </View>
      {mode === 'new' ? (
        <TextField label={t('mom.setup.meetingName')} value={name} onChangeText={setName} placeholder={fallbackName} testID="setup-name" returnKeyType="next" />
      ) : options.data ? (
        meetings.length ? (
          <Section>
            {meetings.map((meeting, index) => (
              <View key={meeting.id}>
                {index ? <Divider /> : null}
                <Row
                  title={meeting.name}
                  detail={meeting.held_on}
                  selected={meeting.id === meetingId}
                  trailing={<Check visible={meeting.id === meetingId} />}
                  onPress={() => setMeetingId(meeting.id)}
                  testID={`setup-meeting-${meeting.id}`}
                />
              </View>
            ))}
          </Section>
        ) : (
          <Text tone="inkSoft">{t('mom.setup.noMeetings')}</Text>
        )
      ) : (
        <StateView loading={options.loading} error={options.error} onRetry={() => void options.refresh()} />
      )}
      <TextField
        label={t('mom.setup.recordingTitle')}
        value={title}
        placeholder={meetingName}
        onChangeText={setTitle}
        testID="setup-title"
      />
      {needsConsent ? (
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: consent }}
          accessibilityLabel={t('mom.setup.consent')}
          accessibilityHint={t('mom.setup.consentHint')}
          onPress={() => setConsent((value) => !value)}
          testID="setup-consent"
          style={({ pressed }) => [styles.consent, pressed && { backgroundColor: colors.surface2 }]}>
          <View style={styles.consentText}>
            <Text variant="row">{t('mom.setup.consent')}</Text>
            <Text variant="footnote" tone="inkSoft">
              {t('mom.setup.consentHint')}
            </Text>
          </View>
          <Switch value={consent} />
        </Pressable>
      ) : (
        <Text variant="footnote" tone="okInk">
          {t('mom.setup.consentKnown')}
        </Text>
      )}
      <Pressable
        accessibilityRole="switch"
        accessibilityState={{ checked: wifiOnly }}
        accessibilityLabel={t('mom.setup.wifiOnly')}
        accessibilityHint={t('mom.setup.wifiOnlyHint')}
        onPress={() => setUploadWifiOnly(!wifiOnly)}
        testID="setup-wifi-only"
        style={({ pressed }) => [styles.consent, pressed && { backgroundColor: colors.surface2 }]}>
        <View style={styles.consentText}>
          <Text variant="row">{t('mom.setup.wifiOnly')}</Text>
          <Text variant="footnote" tone="inkSoft">
            {t('mom.setup.wifiOnlyHint')}
          </Text>
        </View>
        <Switch value={wifiOnly} />
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.sm },
  consent: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48, borderRadius: radius.card },
  consentText: { flex: 1, gap: 2 },
  field: { flexDirection: 'row', alignItems: 'center', minHeight: 60, paddingLeft: space.x14, paddingRight: space.md, borderRadius: radius.field, borderWidth: stroke.thin },
  fieldText: { flex: 1, gap: 2, paddingVertical: space.sm },
});
