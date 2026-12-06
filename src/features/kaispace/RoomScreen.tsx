import { useLocalSearchParams, useRouter } from 'expo-router';
import { memo, useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSession } from '../../auth/session';
import { radius, space, stroke, useTheme } from '../../theme';
import { Banner } from '../../ui/Banner';
import { StateView } from '../../ui/Blocks';
import { Button } from '../../ui/Button';
import { IconButton } from '../../ui/IconButton';
import { useBottomInset } from '../../ui/insets';
import { PushHeader } from '../../ui/PushHeader';
import { Text } from '../../ui/Text';
import { RoundButton } from '../call/ui/CallControls';
import { kaispaceCodes } from './errors';
import { Joystick } from './room/Joystick';
import { zoneAt, type Zone } from './room/model';
import { PeopleSheet } from './room/PeopleSheet';
import { RoomMap } from './room/RoomMap';
import { endedStatuses, selfOf, type RoomView, type Toggle } from './room/state';
import { useRoom } from './room/useRoom';
import { useWalker } from './room/useWalker';

const sessionCodes = new Set<string>(kaispaceCodes);

function useEndedText() {
  const { t } = useTranslation();
  return (view: RoomView): { title: string; body?: string } => {
    if (view.status === 'takenOver') return { title: t('kaispace.room.takenOver.title'), body: t('kaispace.room.takenOver.body') };
    if (view.status === 'removed') return { title: t('kaispace.room.removed.title'), body: t(`kaispace.room.removed.${view.reason ?? 'kicked'}` as never, { name: view.by || t('kaispace.room.admin') }) as string };
    const reason = view.reason ?? 'error';
    if (view.status === 'denied') return { title: t('kaispace.room.denied.title'), body: t(`kaispace.room.denied.${reason}` as never, { defaultValue: t('kaispace.room.denied.error') }) as string };
    if (sessionCodes.has(reason)) return { title: t(`kaispace.errors.${reason}` as never) as string };
    return { title: t(`kaispace.room.failed.${reason}` as never, { defaultValue: t('kaispace.room.failed.unknown') }) as string };
  };
}

function Ended({ view, onBack, onRetry, onTakeBack }: { view: RoomView; onBack: () => void; onRetry: () => void; onTakeBack: () => void }) {
  const { t } = useTranslation();
  const text = useEndedText()(view);
  const retryable = view.status === 'failed' || (view.status === 'denied' && (view.reason === 'room-full' || view.reason === 'error'));
  return (
    <View style={styles.ended} testID="kaispace-room-ended">
      <StateView empty={{ title: text.title, body: text.body, icon: view.status === 'takenOver' ? 'leave' : 'doorLocked' }} testID="kaispace-room" />
      <View style={styles.actions}>
        {view.status === 'takenOver' ? <Button label={t('kaispace.room.takenOver.useHere')} onPress={onTakeBack} testID="kaispace-room-take-back" /> : null}
        {retryable ? <Button label={t('kaispace.retry')} onPress={onRetry} testID="kaispace-room-retry" /> : null}
        <Button label={t('kaispace.room.back')} kind="secondary" onPress={onBack} testID="kaispace-room-back" />
      </View>
    </View>
  );
}

const Controls = memo(function Controls({ hand, micMuted, cameraOff, onToggle }: { hand: boolean; micMuted: boolean; cameraOff: boolean; onToggle: (which: Toggle) => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={[styles.controls, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      <RoundButton icon="raiseHand" label={hand ? t('kaispace.room.lowerHand') : t('kaispace.room.raiseHand')} active={hand} onStage={false} onPress={() => onToggle('hand')} testID="kaispace-hand" />
      <RoundButton icon={micMuted ? 'micOff' : 'mic'} label={micMuted ? t('kaispace.room.micOn') : t('kaispace.room.micOff')} active={!micMuted} onStage={false} onPress={() => onToggle('micMuted')} testID="kaispace-mic" />
      <RoundButton icon={cameraOff ? 'videoOff' : 'video'} label={cameraOff ? t('kaispace.room.cameraOn') : t('kaispace.room.cameraOff')} active={!cameraOff} onStage={false} onPress={() => onToggle('cameraOff')} testID="kaispace-camera" />
    </View>
  );
});

function ZoneChip({ zone, meeting, recording }: { zone: Zone; meeting: boolean; recording: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const detail = [meeting ? t('kaispace.room.meetingHere') : null, recording ? t('kaispace.room.recordingHere') : null].filter(Boolean).join(' · ');
  return (
    <View style={[styles.chip, { backgroundColor: colors.surface, borderColor: colors.line }]} accessibilityLiveRegion="polite" testID="kaispace-zone-chip">
      <Text variant="bodyStrong" numberOfLines={1}>
        {t('kaispace.room.inZone', { zone: zone.name || t('kaispace.room.unnamedZone') })}
      </Text>
      {detail ? (
        <Text variant="footnote" tone={recording ? 'dangerInk' : 'inkSoft'} numberOfLines={1}>
          {detail}
        </Text>
      ) : null}
    </View>
  );
}

function HoldCard({ pending, onAsk, onCancel }: { pending: boolean; onAsk: () => void; onCancel: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={[styles.hold, { backgroundColor: colors.surface, borderColor: colors.line }]} testID="kaispace-hold">
      <Text variant="bodyStrong">{t('kaispace.room.hold.title')}</Text>
      <Text variant="footnote" tone="inkSoft">
        {pending ? t('kaispace.room.hold.waiting') : t('kaispace.room.hold.body')}
      </Text>
      {pending ? (
        <Button label={t('kaispace.room.hold.cancel')} kind="secondary" height={44} onPress={onCancel} testID="kaispace-hold-cancel" />
      ) : (
        <Button label={t('kaispace.room.hold.ask')} height={44} onPress={onAsk} testID="kaispace-hold-ask" />
      )}
    </View>
  );
}

export function RoomScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { active } = useSession();
  const slug = String(useLocalSearchParams<{ slug: string }>().slug ?? '');
  const room = useRoom(active, slug);
  const { view, here, teleport } = room;
  const [people, setPeople] = useState(false);
  const bottom = useBottomInset(space.lg);
  const self = selfOf(view);
  const players = useMemo(() => Object.values(view.players), [view.players]);
  const others = useMemo(() => players.filter((player) => player.id !== view.selfId), [players, view.selfId]);
  const walker = useWalker({ grid: view.map?.grid ?? null, x: room.x, y: room.y, facing: room.facing, walking: room.walking, onMove: room.move, onStop: room.stop });
  const map = view.map;
  const zones = map?.zones;
  const { motion } = room;
  const spotOf = useCallback((id: string, px: number, py: number) => motion.spot(id, px, py), [motion]);
  const onTap = useCallback(
    (worldX: number, worldY: number) => {
      const target = zones ? zoneAt(zones, worldX, worldY) : null;
      if (target && target.id !== here) void teleport(target);
    },
    [zones, here, teleport],
  );
  const leave = useCallback(() => (router.canGoBack() ? router.back() : router.replace('/kaispace')), [router]);
  const ended = endedStatuses.has(view.status);
  const joined = view.status === 'joined';
  const title = view.name || t('kaispace.title');
  const header = useMemo(
    () => (
      <PushHeader
        title={title}
        subtitle={joined ? t('kaispace.room.people', { count: players.length }) : undefined}
        fallback="/kaispace"
        actions={joined ? <IconButton icon="people" label={t('kaispace.room.peopleTitle')} color={colors.onSpine} onPress={() => setPeople(true)} testID="kaispace-people-open" /> : undefined}
      />
    ),
    [title, joined, players.length, colors.onSpine, t],
  );
  const current = here && map ? (map.zones.find((zone) => zone.id === here) ?? null) : null;
  const recordingElsewhere = view.recording.active && view.recording.zoneId !== here ? (map?.zones.find((zone) => zone.id === view.recording.zoneId) ?? null) : null;
  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="kaispace-room">
      {header}
      {ended ? (
        <Ended view={view} onBack={leave} onRetry={room.retry} onTakeBack={room.takeBack} />
      ) : !map ? (
        <StateView loading testID="kaispace-room" />
      ) : (
        <View style={styles.fill}>
          <RoomMap map={map} others={others} spotOf={spotOf} self={self} x={room.x} y={room.y} onTap={onTap} label={t('kaispace.room.map')} />
          <View style={styles.top} pointerEvents="box-none">
            {view.status === 'reconnecting' ? <Banner tone="warn" icon="wifiOff" text={t('kaispace.room.reconnecting')} testID="kaispace-room-reconnecting" /> : null}
            {view.hold.held ? <HoldCard pending={view.hold.pending} onAsk={() => void room.requestRelease()} onCancel={room.cancelRelease} /> : null}
            {current ? <ZoneChip zone={current} meeting={view.meetings[current.id] !== undefined} recording={view.recording.active && view.recording.zoneId === current.id} /> : null}
            {recordingElsewhere ? <Banner tone="neutral" icon="record" text={t('kaispace.room.recordingRoom', { zone: recordingElsewhere.name || t('kaispace.room.unnamedZone') })} testID="kaispace-recording" /> : null}
          </View>
          <View style={[styles.bottom, { paddingBottom: bottom }]} pointerEvents="box-none">
            <Joystick dx={walker.dx} dy={walker.dy} held={walker.held} running={walker.running} wake={walker.wake} label={t('kaispace.room.joystick')} />
            {self ? <Controls hand={self.hand} micMuted={self.micMuted} cameraOff={self.cameraOff} onToggle={room.toggle} /> : null}
          </View>
        </View>
      )}
      {people && map ? <PeopleSheet players={players} zones={map.zones} listed={map.shown} selfId={view.selfId} here={here} onZone={(zone) => { setPeople(false); void teleport(zone); }} onClose={() => setPeople(false)} /> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  ended: { flex: 1, justifyContent: 'center', paddingHorizontal: space.lg, gap: space.lg },
  actions: { gap: space.sm, width: '100%', maxWidth: 360, alignSelf: 'center' },
  top: { position: 'absolute', top: space.md, left: space.lg, right: space.lg, gap: space.sm, alignItems: 'stretch' },
  bottom: { position: 'absolute', left: space.lg, right: space.lg, bottom: 0, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  controls: { gap: space.xs, padding: space.xs, borderRadius: radius.pill, borderWidth: stroke.thin },
  chip: { alignSelf: 'flex-start', maxWidth: '100%', paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.card, borderWidth: stroke.thin },
  hold: { padding: space.md, gap: space.sm, borderRadius: radius.card, borderWidth: stroke.thin },
});
