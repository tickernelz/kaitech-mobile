import { useRouter } from 'expo-router';
import type { TFunction } from 'i18next';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Pressable } from '../../ui/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useWindowClass } from '../../layout/windowClass';
import { radius, space, stroke, type as typography, useTheme } from '../../theme';
import { Text } from '../../ui/Text';
import { Icon, type IconName } from '../../ui/icons';
import { IconButton } from '../../ui/IconButton';
import { Chip } from '../../ui/Blocks';
import { useMomFormat, Waveform } from './parts';
import {
  clock,
  describeMarker,
  discardRecording,
  mark,
  pause,
  resume,
  stop,
  useRecorderClock,
  useRecording,
  type Recording,
} from './recorder';
import { confirm } from '../../ui/dialog';

async function confirmStop(t: TFunction) {
  if (await confirm({ title: t('mom.recorder.stopTitle'), body: t('mom.recorder.stopBody'), cancel: t('mom.recorder.cancel'), confirm: t('mom.recorder.stop'), icon: 'stop', testID: 'recorder-stop-dialog' })) await stop();
}

async function confirmDiscard(t: TFunction) {
  const go = await confirm({ title: t('mom.recorder.discardTitle'), body: t('mom.recorder.discardBody'), cancel: t('mom.recorder.cancel'), confirm: t('mom.recorder.discard'), danger: true, icon: 'trash', testID: 'recorder-discard-dialog' });
  if (go) await discardRecording();
}

function RoundButton({
  icon,
  label,
  onPress,
  big = false,
  danger = false,
  disabled,
  testID,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  big?: boolean;
  danger?: boolean;
  disabled?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  const size = big ? 76 : 60;
  return (
    <View style={styles.roundWrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: !!disabled }}
        disabled={disabled}
        onPress={onPress}
        testID={testID}
        style={({ pressed }) => [
          styles.round,
          {
            width: size,
            height: size,
            backgroundColor: danger ? colors.danger : colors.surface,
            borderColor: colors.line,
            borderWidth: danger ? 0 : stroke.thin,
            opacity: disabled ? 0.4 : pressed ? 0.8 : 1,
          },
        ]}>
        <Icon name={icon} size={big ? 28 : 24} color={danger ? colors.onDanger : colors.ink} />
      </Pressable>
      <Text variant="footnote" style={styles.roundLabel} maxFontSizeMultiplier={1.6}>
        {label}
      </Text>
    </View>
  );
}

function Controls({ recording, compact = false }: { recording: Recording; compact?: boolean }) {
  const { t } = useTranslation();
  const saving = recording.phase === 'saving';
  const paused = recording.phase === 'paused';
  if (compact) {
    return (
      <View style={styles.barControls}>
        <SmallRound icon="flag" label={t('mom.recorder.mark')} onPress={() => void mark()} disabled={saving} testID="bar-mark" />
        <SmallRound icon={paused ? 'record' : 'pause'} label={paused ? t('mom.recorder.resume') : t('mom.recorder.pause')} onPress={paused ? resume : pause} disabled={saving} />
        <SmallRound icon="stop" label={t('mom.recorder.stop')} onPress={() => confirmStop(t)} disabled={saving} danger testID="bar-stop" />
      </View>
    );
  }
  return (
    <View style={styles.controls}>
      <RoundButton icon="flag" label={t('mom.recorder.mark')} onPress={() => void mark()} disabled={saving} testID="recorder-mark" />
      <RoundButton
        icon={paused ? 'record' : 'pause'}
        label={paused ? t('mom.recorder.resume') : t('mom.recorder.pause')}
        onPress={paused ? resume : pause}
        disabled={saving}
        testID={paused ? 'recorder-resume' : 'recorder-pause'}
      />
      <RoundButton icon="stop" label={t('mom.recorder.stop')} onPress={() => confirmStop(t)} disabled={saving} big danger testID="recorder-stop" />
    </View>
  );
}

function SmallRound({
  icon,
  label,
  onPress,
  disabled,
  danger,
  testID,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.smallRound,
        { backgroundColor: danger ? colors.danger : pressed ? colors.surface2 : colors.surface, borderColor: colors.line, opacity: disabled ? 0.4 : 1 },
      ]}>
      <Icon name={icon} size={24} color={danger ? colors.onDanger : colors.ink} />
    </Pressable>
  );
}

function StatusChip({ recording }: { recording: Recording }) {
  const { t } = useTranslation();
  if (recording.phase === 'saving') return <Chip tone="neutral" label={t('mom.recorder.saving')} />;
  if (recording.phase === 'paused') return <Chip tone="warn" label={t('mom.recorder.paused')} />;
  return <Chip tone="danger" label={t('mom.recorder.recording')} />;
}

function Markers({ recording }: { recording: Recording }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (!recording.markers.length) return null;
  return (
    <View style={styles.markers}>
      <View style={styles.sectionHead}>
        <Text variant="headline" accessibilityRole="header" style={styles.fill}>
          {t('mom.recorder.markers')}
        </Text>
        <Text variant="button" tone="inkSoft">
          {recording.markers.length}
        </Text>
      </View>
      <View style={[styles.markerCard, { backgroundColor: colors.surface, borderColor: colors.line }]} testID="recorder-markers">
        {recording.markers.map((marker, index) => (
          <View key={marker.id}>
            {index ? <View style={[styles.markerRule, { backgroundColor: colors.line }]} testID="marker-rule" /> : null}
            <View style={styles.marker} testID={`marker-${marker.id}`}>
              <View style={[styles.markerTile, { backgroundColor: colors.neutralBand }]}>
                <Icon name="flag" size={22} color={colors.neutralInk} />
              </View>
              <View style={styles.markerText}>
                <TextInput
                  defaultValue={marker.text}
                  placeholder={t('mom.recorder.markerPlaceholder')}
                  placeholderTextColor={colors.inkFaint}
                  accessibilityLabel={`${t('mom.recorder.markerPlaceholder')} ${clock(marker.atMs)}`}
                  onChangeText={(text) => describeMarker(marker.id, text)}
                  style={[typography.row, styles.markerInput, { color: colors.ink }]}
                  testID="marker-text"
                  multiline
                />
                <Text variant="footnote" tone="inkSoft" style={styles.mono}>
                  {clock(marker.atMs)}
                </Text>
              </View>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

export function RecorderScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const format = useMomFormat();
  const recording = useRecording();
  const { landscape, height } = useWindowClass();
  const live = useRecorderClock(recording?.phase === 'recording', waveBars);

  useEffect(() => {
    if (recording) return;
    if (router.canGoBack()) router.back();
    else router.replace('/mom');
  }, [recording, router]);

  if (!recording) return null;
  const durationMs = recording.phase === 'recording' ? live.durationMs : recording.durationMs;
  const side = landscape && height < 520;
  const facts = [t('mom.recorder.format', { kbps: recording.bitRate / 1000 }), t('mom.recorder.size', { size: format.size(((durationMs / 1000) * recording.bitRate) / 8) }), t('mom.recorder.screenOff')];
  const meter = (
    <View style={styles.meter}>
      <View style={styles.clockGroup}>
        <StatusChip recording={recording} />
        <Text
          variant="timer"
          style={[styles.timer, { color: colors.ink }]}
          maxFontSizeMultiplier={1.3}
          accessibilityLabel={t('mom.recorder.elapsed', { time: clock(durationMs) })}
          testID="recorder-time">
          {clock(durationMs)}
        </Text>
      </View>
      <Waveform levels={live.levels} bars={waveBars} color={colors.primary} height={side ? 32 : waveHeight} />
      <View style={styles.facts} testID="recorder-facts">
        {facts.map((fact) => (
          <View key={fact} style={[styles.fact, { backgroundColor: colors.neutralBand }]}>
            <Text variant="label" tone="neutralInk">
              {fact}
            </Text>
          </View>
        ))}
      </View>
      {recording.consentAt ? (
        <View style={[styles.consent, { backgroundColor: colors.okBand }]} testID="recorder-consent">
          <Icon name="checkCircle" size={20} color={colors.okInk} />
          <Text variant="footnote" tone="okInk" style={styles.fill}>
            {t('mom.recorder.consent', { time: format.time(recording.consentAt) })}
          </Text>
        </View>
      ) : null}
    </View>
  );
  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: colors.canvas }]} testID="mom-recorder">
      <View style={styles.header}>
        <IconButton icon="chevronDown" label={t('mom.recorder.minimize')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/mom'))} testID="recorder-minimize" />
        <View style={styles.titles}>
          <Text variant="headline" numberOfLines={1} accessibilityRole="header">
            {recording.title}
          </Text>
          <Text variant="footnote" tone="inkSoft" numberOfLines={1}>
            {recording.programme.name}
          </Text>
        </View>
        <IconButton icon="close" label={t('mom.recorder.discard')} onPress={() => confirmDiscard(t)} testID="recorder-discard" />
      </View>
      <ScrollView contentContainerStyle={[styles.body, side && styles.bodySide]} keyboardShouldPersistTaps="handled">
        {side ? (
          <>
            <View style={styles.column}>{meter}</View>
            <View style={styles.column}>
              <Controls recording={recording} />
              <Markers recording={recording} />
            </View>
          </>
        ) : (
          <>
            {meter}
            <Controls recording={recording} />
            <Markers recording={recording} />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

export function RecorderBar({ recording }: { recording: Recording }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const live = useRecorderClock(recording.phase === 'recording', 18);
  const durationMs = recording.phase === 'recording' ? live.durationMs : recording.durationMs;
  return (
    <View style={[styles.bar, { backgroundColor: colors.surface, borderColor: colors.line }]} testID="recorder-bar">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('mom.openRecorder')}
        onPress={() => router.push('/mom/record')}
        style={styles.barMain}
        testID="recorder-bar-open">
        <View style={[styles.dot, { backgroundColor: recording.phase === 'paused' ? colors.edge : colors.danger }]} />
        <View style={styles.titles}>
          <Text variant="callout" numberOfLines={1} style={styles.strong}>
            {recording.title}
          </Text>
          <Text variant="footnote" tone="inkSoft" style={styles.mono}>
            {clock(durationMs)}
          </Text>
        </View>
        <Waveform levels={live.levels} bars={18} color={colors.primary} height={24} />
      </Pressable>
      <Controls recording={recording} compact />
    </View>
  );
}

const waveBars = 60;
const waveHeight = 64;
const markerTile = 40;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  strong: { fontWeight: '600' },
  mono: { fontVariant: ['tabular-nums'] },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, minHeight: 56 },
  titles: { flex: 1, gap: 2 },
  body: { padding: space.lg, gap: space.x14, width: '100%', maxWidth: 720, alignSelf: 'center' },
  bodySide: { flexDirection: 'row', maxWidth: 1000, paddingVertical: space.md },
  column: { flex: 1, gap: space.lg },
  meter: { alignItems: 'center', gap: space.x14 },
  clockGroup: { alignItems: 'center', gap: space.xs },
  timer: { fontVariant: ['tabular-nums'] },
  facts: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.x6 },
  fact: { borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: space.x3 },
  consent: { flexDirection: 'row', alignItems: 'flex-start', gap: space.x10, alignSelf: 'stretch', paddingVertical: space.x10, paddingHorizontal: space.md, borderRadius: radius.card },
  controls: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', gap: space.xxl, flexWrap: 'wrap' },
  roundWrap: { alignItems: 'center', gap: space.sm, minWidth: 60 },
  round: { borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  roundLabel: { textAlign: 'center' },
  markers: { gap: space.md, alignSelf: 'stretch' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 2 },
  markerCard: { borderRadius: radius.card, borderWidth: stroke.thin, overflow: 'hidden' },
  marker: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md },
  markerTile: { width: markerTile, height: markerTile, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' },
  markerText: { flex: 1, gap: space.xs },
  markerRule: { height: stroke.thin, marginLeft: space.md + markerTile + space.md },
  markerInput: { padding: 0 },
  bar: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.sm, borderBottomWidth: stroke.hairline },
  barMain: { flex: 1, minWidth: 240, flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48 },
  barControls: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  smallRound: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', borderWidth: stroke.thin },
  dot: { width: 12, height: 12, borderRadius: 6 },
});
