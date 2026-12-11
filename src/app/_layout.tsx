import '../i18n';
import '../features/kaispace/session';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, type ReactNode } from 'react';
import { AppState, StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { ReducedMotionConfig, ReduceMotion, useReducedMotion } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { getSession, useSession, verifyActiveSession } from '../auth/session';
import { CallRuntime, CallStrip } from '../features/call/CallRuntime';
import { RoomRuntime } from '../features/kaispace/RoomRuntime';
import { setLocked } from '../features/call/call';
import { ChatRuntime } from '../features/chat/ChatRuntime';
import { RecordingCapsule } from '../features/mom/RecordingCapsule';
import { LockScreen } from '../lock/LockScreen';
import { useStackOptions } from '../layout/stackOptions';
import { useLock } from '../lock/lock';
import { useRecentsGuard } from '../lock/useRecentsGuard';
import { useTheme } from '../theme';
import { seedReduceMotion, useReduceMotion } from '../theme/reduceMotion';
import { applyTheme, useAppliedTheme } from '../features/appearance/appearance';
import { DialogLayer } from '../ui/Dialog';
import { holdDialogs } from '../ui/dialog';
import { firstScreenDrawn, holdSplash, splashGone } from '../ui/launch';

holdSplash();
applyTheme(getSession().activeId);

function ScreenLayout({ children }: { children: ReactNode }) {
  return (
    <View style={styles.fill} onLayout={splashGone() ? undefined : firstScreenDrawn}>
      {children}
    </View>
  );
}

export default function RootLayout() {
  const { colors } = useTheme();
  const atLaunch = useReducedMotion();
  seedReduceMotion(atLaunch);
  const reduceMotion = useReduceMotion();
  const fade = reduceMotion ? 'none' : 'fade';
  const stackOptions = useStackOptions();
  const { width, height } = useWindowDimensions();
  const session = useSession();
  const lock = useLock();
  const hasAccount = session.active !== null;
  const signedIn = hasAccount && !session.expired;
  const locked = signedIn && lock.locked;
  useRecentsGuard(signedIn && lock.enabled);
  useAppliedTheme(signedIn ? session.activeId : null);
  useEffect(() => {
    setLocked(signedIn && lock.locked);
    holdDialogs(signedIn && lock.locked);
  }, [signedIn, lock.locked]);
  const home = !hasAccount ? '/welcome' : session.expired ? '/expired' : session.onboarded ? '/' : '/setup';

  useEffect(() => {
    if (!session.activeId) return;
    void verifyActiveSession();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') void verifyActiveSession();
    });
    return () => subscription.remove();
  }, [session.activeId]);

  return (
    <GestureHandlerRootView style={[styles.fill, { backgroundColor: colors.canvas }]}>
    <ReducedMotionConfig mode={reduceMotion ? ReduceMotion.Always : ReduceMotion.Never} />
    <SafeAreaProvider>
      <KeyboardProvider>
      <StatusBar style="auto" />
      <ChatRuntime account={signedIn && session.onboarded ? session.active : null} />
      <View style={{ width, height }} importantForAccessibility={locked ? 'no-hide-descendants' : 'auto'} pointerEvents={locked ? 'none' : 'auto'}>
        {signedIn && session.onboarded ? <CallStrip /> : null}
        <SafeAreaProvider style={styles.fill}>
        <Stack screenLayout={ScreenLayout} screenOptions={stackOptions}>
          <Stack.Protected guard={signedIn && session.onboarded} redirectTo={home}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="chat/[id]" options={{ animation: reduceMotion ? 'none' : 'slide_from_right' }} />
            <Stack.Screen name="chat-info/[id]" options={{ animation: reduceMotion ? 'none' : 'slide_from_right' }} />
            <Stack.Screen name="archive" options={{ animation: reduceMotion ? 'none' : 'slide_from_right' }} />
            <Stack.Screen name="call/[id]" options={{ presentation: 'fullScreenModal', animation: fade }} />
            <Stack.Screen name="recording/[id]" options={{ presentation: 'fullScreenModal', animation: fade }} />
            <Stack.Screen name="media" options={{ presentation: 'fullScreenModal', animation: fade }} />
            <Stack.Screen name="pdf" options={{ presentation: 'fullScreenModal', animation: fade }} />
            <Stack.Screen name="place" />
            <Stack.Screen name="program" />
            <Stack.Screen name="mom" />
            <Stack.Screen name="email" />
            <Stack.Screen name="approvals" />
            <Stack.Screen name="attendance" />
            <Stack.Screen name="leave" />
            <Stack.Screen name="files" />
            <Stack.Screen name="calendar" />
            <Stack.Screen name="tables" />
            <Stack.Screen name="search" options={{ animation: fade }} />
            <Stack.Screen name="ticket/[id]" options={{ animation: reduceMotion ? 'none' : 'slide_from_right' }} />
            <Stack.Screen name="flow-approval/[flow]" options={{ animation: reduceMotion ? 'none' : 'slide_from_right' }} />
            <Stack.Screen name="notifications" options={{ animation: reduceMotion ? 'none' : 'slide_from_right' }} />
            <Stack.Screen name="settings" options={{ presentation: 'modal' }} />
            <Stack.Screen name="person/[id]" options={{ presentation: 'modal' }} />
            <Stack.Screen name="add-account" options={{ presentation: 'modal' }} />
          </Stack.Protected>
          <Stack.Protected guard={signedIn && !session.onboarded} redirectTo={home}>
            <Stack.Screen name="setup" options={{ animation: fade }} />
            <Stack.Screen name="permissions" options={{ animation: reduceMotion ? 'none' : 'slide_from_right' }} />
          </Stack.Protected>
          <Stack.Protected guard={hasAccount && session.expired} redirectTo={home}>
            <Stack.Screen name="expired" options={{ animation: fade }} />
            <Stack.Screen name="expired-sign-in" options={{ animation: reduceMotion ? 'none' : 'slide_from_right' }} />
          </Stack.Protected>
          <Stack.Protected guard={!hasAccount} redirectTo={home}>
            <Stack.Screen name="welcome" options={{ animation: fade }} />
            <Stack.Screen name="sign-in" />
          </Stack.Protected>
          <Stack.Screen name="two-factor" options={{ animation: reduceMotion ? 'none' : 'slide_from_right' }} />
          <Stack.Screen name="connect-phone" options={{ animation: reduceMotion ? 'none' : 'slide_from_right' }} />
          <Stack.Screen name="guest" options={{ animation: fade, gestureEnabled: false }} />
        </Stack>
        <DialogLayer root />
        </SafeAreaProvider>
        {signedIn && session.onboarded ? <RecordingCapsule /> : null}
      </View>
      <CallRuntime account={signedIn && session.onboarded ? session.active : null} />
      <RoomRuntime account={signedIn && session.onboarded ? session.active : null} />
      {locked ? <LockScreen /> : null}
      </KeyboardProvider>
    </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
