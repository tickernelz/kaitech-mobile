import { usePathname, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useKeyboardState } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSession } from '../../auth/session';
import { setCapsuleRoom, useThreadOverlap } from '../../layout/capsuleRoom';
import { railWidth } from '../../layout/NavRail';
import { railModule } from '../../layout/railContext';
import { tabBarCover } from '../../layout/tabBar';
import { routes } from '../../layout/tabs';
import { useWindowClass } from '../../layout/windowClass';
import { useSelectedChannel } from '../chat/selection';
import { radius, shadow, space, stroke, useTheme } from '../../theme';
import { fabClearance, fabSize } from '../../ui/fabSpace';
import { useBottomInset } from '../../ui/insets';
import { callPillThickness, pill } from '../../ui/pill';
import { Pressable } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { useUndo, useUndoBarHeight } from '../../ui/undo';
import { clock, useRecorderClock, useRecording } from './recorder';

const tabHrefs: ReadonlySet<string> = new Set(Object.values(routes).map((route) => route.href));

export function RecordingCapsule() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { windowClass } = useWindowClass();
  const selectedChannel = useSelectedChannel();
  const { activeId } = useSession();
  const recording = useRecording();
  const keyboardVisible = useKeyboardState((state) => state.isVisible);
  const undo = useUndo();
  const undoHeight = useUndoBarHeight();
  const bottomInset = useBottomInset(0);
  const shown = recording !== null && recording.phase !== 'saving' && recording.account === activeId && pathname !== '/mom/record' && !keyboardVisible;
  const live = useRecorderClock(shown && recording?.phase === 'recording', 1, 1000);
  const compact = windowClass === 'compact';
  const chatShell = pathname === '/' || pathname === '/archive';
  const threadChannel = pathname.startsWith('/chat/') ? Number(pathname.split('/')[2]) : windowClass === 'expanded' && chatShell ? selectedChannel : null;
  const threadOverlap = useThreadOverlap(threadChannel);
  const composerOverlap = threadOverlap ?? bottomInset + space.sm + pill.composer.height + space.sm;
  let bottom = threadChannel !== null
    ? composerOverlap + space.sm
    : tabHrefs.has(pathname)
      ? compact
        ? tabBarCover(bottomInset) + space.sm
        : bottomInset + space.lg + fabSize + space.sm
      : bottomInset + space.sm;
  if (pathname.startsWith('/call/')) bottom = Math.max(bottom, bottomInset + space.lg + callPillThickness(pill.call.button) + space.sm);
  if (undo) bottom += undoHeight + space.sm;
  useEffect(() => {
    setCapsuleRoom(shown ? { shown: true, bottom } : { shown: false });
  }, [shown, bottom]);
  useEffect(() => () => setCapsuleRoom({ shown: false }), []);
  if (!shown || !recording) return null;
  const paddingLeft = insets.left + space.lg + (!compact && (tabHrefs.has(pathname) || railModule(pathname)) ? railWidth : 0);
  const time = clock(recording.phase === 'recording' ? live.durationMs : recording.durationMs);
  const status = recording.phase === 'paused' ? t('mom.pausedNow', { time }) : t('mom.recordingNow', { time });
  return (
    <View
      pointerEvents="box-none"
      onLayout={(event) => setCapsuleRoom({ height: event.nativeEvent.layout.height })}
      style={[styles.wrap, { bottom, paddingLeft, paddingRight: insets.right + fabClearance }]}
      testID="recording-capsule-wrap">
      <View style={[styles.capsule, { backgroundColor: colors.surface, borderColor: colors.line }]} testID="recording-capsule-surface">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('mom.capsuleLabel', { title: recording.title, status })}
          onPress={() => router.push('/mom/record')}
          style={({ pressed }) => [styles.press, { opacity: pressed ? 0.8 : 1 }]}
          testID="recording-capsule">
          <View style={[styles.dot, { backgroundColor: colors.danger }]} />
          <View style={styles.lineText}>
            <Text variant="callout" style={styles.strong} numberOfLines={1}>
              {recording.title}
            </Text>
            <Text variant="footnote" tone="dangerInk" numberOfLines={1}>
              {status}
            </Text>
          </View>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'flex-start' },
  capsule: { maxWidth: '100%', borderRadius: radius.pill, borderWidth: stroke.thin, boxShadow: shadow.fab },
  press: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingHorizontal: space.lg, paddingVertical: space.sm, borderRadius: radius.pill },
  dot: { width: 12, height: 12, borderRadius: 6 },
  lineText: { flexShrink: 1, gap: 2 },
  strong: { fontWeight: '600' },
});
