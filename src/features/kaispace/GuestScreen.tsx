import { Stack, useFocusEffect, useRouter } from 'expo-router';
import type { TFunction } from 'i18next';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError } from '../../api/odoo';
import { AppError } from '../../auth/errors';
import { space, useTheme } from '../../theme';
import { StateView } from '../../ui/Blocks';
import { Button } from '../../ui/Button';
import { Screen } from '../../ui/Screen';
import { Text } from '../../ui/Text';
import { TextField, type TextFieldRef } from '../../ui/TextField';
import { useAlive } from '../../ui/useAlive';
import { claimLive, holdLive } from '../call/exclusive';
import { ensureBluetooth } from '../call/permissions';
import { kaispaceError } from './errors';
import { endGuestVisit, guestNameMax, guestRoomUrl, guestSignInScript, guestSignOutScript, joinAsGuest, type GuestSession } from './guest';
import { takeGuestInvite } from './links';
import { backScript, type EmbedEvent } from './web/embed';
import { KaispaceWebView, type KaispaceWebRef } from './web/KaispaceWebView';

export type GuestEnded = 'invalid' | 'expired' | 'removed' | 'takenOver' | 'switched' | 'failed';

type Phase = { kind: 'form' } | { kind: 'room'; session: GuestSession } | { kind: 'ended'; ended: GuestEnded; message?: string };
type Target = Phase | 'close';

export const clearDeadlineMs = 1500;

const guestCodes = new Set(['guest_input', 'guest_password', 'guest_link_invalid', 'guest_link_expired']);

export function guestError(error: unknown, t: TFunction): string {
  if (error instanceof ApiError && guestCodes.has(error.code)) return t(`kaispace.guest.errors.${error.code}` as never) as string;
  if (error instanceof AppError && error.code === 'network') return t('kaispace.guest.errors.network');
  return kaispaceError(error, t);
}

function GuestEndedView({ ended, message, onClose }: { ended: GuestEnded; message?: string; onClose: () => void }) {
  const { t } = useTranslation();
  const body = ended === 'removed' && message ? message : t(`kaispace.guest.ended.${ended}.body`);
  return (
    <View style={styles.ended} testID="kaispace-guest-ended">
      <StateView empty={{ title: t(`kaispace.guest.ended.${ended}.title`), body, icon: 'doorLocked' }} testID={`kaispace-guest-${ended}`} />
      <View style={styles.actions}>
        <Button label={t('kaispace.guest.close')} kind="secondary" onPress={onClose} testID="kaispace-guest-close" />
      </View>
    </View>
  );
}

export function GuestScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const alive = useAlive();
  const [invite] = useState(takeGuestInvite);
  const [phase, setPhase] = useState<Phase>(invite ? { kind: 'form' } : { kind: 'ended', ended: 'invalid' });
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<'name' | 'password' | null>(null);
  const passwordRef = useRef<TextFieldRef>(null);
  const web = useRef<KaispaceWebRef>(null);
  const pending = useRef<Target | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const session = phase.kind === 'room' ? phase.session : null;

  const close = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [router]);

  const apply = useCallback(() => {
    const target = pending.current;
    if (!target) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (target === 'close') close();
    else setPhase(target);
  }, [close]);

  const finish = useCallback(
    (target: Target) => {
      if (pending.current) return;
      pending.current = target;
      if (invite) void endGuestVisit(invite.baseUrl);
      if (!web.current) {
        apply();
        return;
      }
      web.current.injectJavaScript(guestSignOutScript);
      timer.current = setTimeout(apply, clearDeadlineMs);
    },
    [invite, apply],
  );

  useEffect(() => {
    if (!session) return;
    pending.current = null;
    const page = web.current;
    const release = holdLive('room', {
      live: () => pending.current === null,
      end: async () => finish({ kind: 'ended', ended: 'switched' }),
    });
    return () => {
      release();
      if (timer.current) clearTimeout(timer.current);
      if (pending.current === null) {
        page?.injectJavaScript(guestSignOutScript);
        void endGuestVisit(session.baseUrl);
      }
    };
  }, [session, finish]);

  const onEvent = useCallback(
    (event: EmbedEvent) => {
      if (pending.current) {
        if (event.type === 'left') apply();
        return;
      }
      if (event.type === 'ready') return;
      if (event.type === 'left') finish('close');
      else if (event.type === 'taken_over') finish({ kind: 'ended', ended: 'takenOver' });
      else if (event.type === 'removed') finish({ kind: 'ended', ended: 'removed', message: event.message });
      else if (event.type === 'session_ended') finish({ kind: 'ended', ended: 'expired' });
      else finish({ kind: 'ended', ended: 'failed' });
    },
    [apply, finish],
  );

  const failed = useCallback(() => finish({ kind: 'ended', ended: 'failed' }), [finish]);

  useFocusEffect(
    useCallback(() => {
      if (!session) return;
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        if (!pending.current) web.current?.injectJavaScript(backScript);
        return true;
      });
      return () => subscription.remove();
    }, [session]),
  );

  const join = async () => {
    if (!invite || busy) return;
    if (!name.trim()) {
      setMissing('name');
      return;
    }
    if (!password) {
      setMissing('password');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (!(await claimLive('room'))) return;
      await ensureBluetooth();
      const joined = await joinAsGuest(invite, name, password);
      if (!alive()) return;
      setPassword('');
      setPhase({ kind: 'room', session: joined });
    } catch (caught) {
      if (alive()) setError(guestError(caught, t));
    } finally {
      if (alive()) setBusy(false);
    }
  };

  const edit = (set: (next: string) => void) => (next: string) => {
    set(next);
    setMissing(null);
    if (error) setError(null);
  };

  if (phase.kind === 'ended') {
    return (
      <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="kaispace-guest">
        <GuestEndedView ended={phase.ended} message={phase.message} onClose={close} />
      </SafeAreaView>
    );
  }

  if (session) {
    return (
      <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="kaispace-guest">
        <Stack.Screen options={{ gestureEnabled: false }} />
        <KaispaceWebView
          webRef={web}
          uri={guestRoomUrl(session)}
          script={guestSignInScript(session)}
          baseUrl={session.baseUrl}
          sharedCookies
          onEvent={onEvent}
          onFailed={failed}
          testID="kaispace-guest-web"
          stateTestID="kaispace-guest"
        />
      </SafeAreaView>
    );
  }

  return (
    <Screen
      scroll
      testID="kaispace-guest"
      footer={
        <View style={styles.footer}>
          {error ? (
            <Text tone="dangerInk" accessibilityRole="alert" accessibilityLiveRegion="polite" testID="kaispace-guest-error">
              {error}
            </Text>
          ) : null}
          <Button label={t('kaispace.guest.join')} busy={busy} onPress={() => void join()} testID="kaispace-guest-join" />
          <Button kind="plain" label={t('kaispace.guest.cancel')} onPress={close} disabled={busy} testID="kaispace-guest-cancel" />
        </View>
      }>
      <Text variant="title" accessibilityRole="header" testID="kaispace-guest-title">
        {t('kaispace.guest.title')}
      </Text>
      <Text tone="inkSoft">{t('kaispace.guest.body')}</Text>
      <TextField
        label={t('kaispace.guest.name')}
        value={name}
        onChangeText={edit(setName)}
        error={missing === 'name' ? t('kaispace.guest.nameRequired') : null}
        maxLength={guestNameMax}
        autoComplete="name"
        textContentType="name"
        autoCapitalize="words"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
        editable={!busy}
        testID="kaispace-guest-name"
      />
      <TextField
        ref={passwordRef}
        label={t('kaispace.guest.password')}
        hint={t('kaispace.guest.passwordHint')}
        value={password}
        onChangeText={edit(setPassword)}
        error={missing === 'password' ? t('kaispace.guest.passwordRequired') : null}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        textContentType="none"
        returnKeyType="go"
        onSubmitEditing={() => void join()}
        editable={!busy}
        testID="kaispace-guest-password"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  footer: { gap: space.sm },
  ended: { flex: 1, justifyContent: 'center', paddingHorizontal: space.lg, gap: space.lg },
  actions: { gap: space.sm, width: '100%', maxWidth: 360, alignSelf: 'center' },
});
