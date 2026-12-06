import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, Linking, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';
import { getSession, useSession } from '../../auth/session';
import { space, useTheme } from '../../theme';
import { StateView } from '../../ui/Blocks';
import { Button } from '../../ui/Button';
import { claimLive, holdLive } from '../call/exclusive';
import { ensureBluetooth, ensureNotifications } from '../call/permissions';
import { kaispaceError } from './errors';
import { kaispaceSession, type KaiSession } from './session';
import { backScript, embedEvent, opensOutside, roomUrl, signInScript, signOutScript, staysInRoom, type EmbedEvent } from './web/embed';
import { onReopenRoom, onRoomAction, startRoomPresence, stopRoomPresence } from './web/presence';

type Ended =
  | { kind: 'takenOver'; renew: boolean }
  | { kind: 'removed'; body: string }
  | { kind: 'notFound' }
  | { kind: 'expired' }
  | { kind: 'switched' }
  | { kind: 'background' }
  | { kind: 'failed'; error?: unknown };

type Phase = { kind: 'signing' } | { kind: 'open'; session: KaiSession } | { kind: 'ended'; ended: Ended };

function EndedView({ ended, onBack, onRetry, onTakeBack }: { ended: Ended; onBack: () => void; onRetry: () => void; onTakeBack: () => void }) {
  const { t } = useTranslation();
  const text =
    ended.kind === 'takenOver'
      ? { title: t('kaispace.room.takenOver.title'), body: t('kaispace.room.takenOver.body') }
      : ended.kind === 'removed'
        ? { title: t('kaispace.room.removed.title'), body: ended.body || undefined }
        : ended.kind === 'notFound'
          ? { title: t('kaispace.room.denied.title'), body: t('kaispace.room.denied.not-found') }
          : ended.kind === 'expired'
            ? { title: t('kaispace.room.failed.invalid_token') }
            : ended.kind === 'switched' || ended.kind === 'background'
              ? { title: t(`kaispace.room.${ended.kind}.title`), body: t(`kaispace.room.${ended.kind}.body`) }
              : { title: ended.error === undefined ? t('kaispace.room.failed.unknown') : kaispaceError(ended.error, t) };
  const rejoin = ended.kind === 'switched' || ended.kind === 'background';
  const retryable = ended.kind === 'failed' || ended.kind === 'expired';
  return (
    <View style={styles.ended} testID="kaispace-room-ended">
      <StateView empty={{ title: text.title, body: text.body, icon: ended.kind === 'takenOver' ? 'leave' : 'doorLocked' }} testID="kaispace-room" />
      <View style={styles.actions}>
        {ended.kind === 'takenOver' ? <Button label={t('kaispace.room.takenOver.useHere')} onPress={onTakeBack} testID="kaispace-room-take-back" /> : null}
        {retryable ? <Button label={t('kaispace.retry')} onPress={onRetry} testID="kaispace-room-retry" /> : null}
        {rejoin ? <Button label={t('kaispace.room.goBackIn')} onPress={onRetry} testID="kaispace-room-rejoin" /> : null}
        <Button label={t('kaispace.room.back')} kind="secondary" onPress={onBack} testID="kaispace-room-back" />
      </View>
    </View>
  );
}

export function RoomWebScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { active } = useSession();
  const params = useLocalSearchParams<{ slug: string; name?: string }>();
  const slug = String(params.slug ?? '');
  const name = String(params.name ?? '');
  const [phase, setPhase] = useState<Phase>({ kind: 'signing' });
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const web = useRef<ComponentRef<typeof WebView>>(null);
  const bridged = useRef(false);
  const refused = useRef<string | undefined>(undefined);
  const renewed = useRef(false);
  const over = useRef(false);
  const token = useRef<string | undefined>(undefined);
  const accountId = active?.id ?? null;

  const restart = useCallback((refuse?: string) => {
    refused.current = refuse;
    over.current = false;
    bridged.current = false;
    setLoaded(false);
    setPhase({ kind: 'signing' });
    setAttempt((value) => value + 1);
  }, []);

  const leave = useCallback(() => {
    web.current?.injectJavaScript(signOutScript);
    if (router.canGoBack()) router.back();
    else router.replace('/kaispace');
  }, [router]);

  const end = useCallback((ended: Ended) => {
    over.current = true;
    web.current?.injectJavaScript(signOutScript);
    setPhase({ kind: 'ended', ended });
  }, []);

  useEffect(() => {
    const signedIn = getSession().accounts.find((account) => account.id === accountId);
    if (!signedIn) return;
    let live = true;
    void (async () => {
      if (!(await claimLive('room'))) {
        if (live) leave();
        return;
      }
      await ensureBluetooth();
      await ensureNotifications();
      if (!live) return;
      try {
        const session = await kaispaceSession(signedIn, refused.current);
        if (!live) return;
        token.current = session.token;
        setPhase({ kind: 'open', session });
      } catch (error) {
        if (live) setPhase({ kind: 'ended', ended: { kind: 'failed', error } });
      }
    })();
    return () => {
      live = false;
    };
  }, [accountId, attempt, leave]);

  const session = phase.kind === 'open' ? phase.session : null;

  useEffect(() => {
    if (!session || !accountId) return;
    const release = holdLive('room', {
      live: () => !over.current,
      end: async () => end({ kind: 'switched' }),
    });
    return () => {
      release();
      stopRoomPresence(slug);
    };
  }, [session, accountId, slug, end]);

  useFocusEffect(
    useCallback(() => {
      if (session && accountId) startRoomPresence(slug, name, accountId, session.baseUrl);
    }, [session, accountId, slug, name]),
  );

  useEffect(
    () =>
      onRoomAction((action, target) => {
        if (over.current || (target && target !== slug)) return;
        if (action === 'leave') leave();
        else end({ kind: 'background' });
      }),
    [slug, leave, end],
  );

  useEffect(
    () =>
      onReopenRoom((target) => {
        if (target === slug && over.current) restart();
      }),
    [slug, restart],
  );

  const onEvent = useCallback(
    (event: EmbedEvent) => {
      if (over.current) return;
      if (event.type === 'ready') {
        bridged.current = true;
        renewed.current = false;
      } else if (event.type === 'left') leave();
      else if (event.type === 'taken_over') end({ kind: 'takenOver', renew: false });
      else if (event.type === 'removed') end({ kind: 'removed', body: event.message });
      else if (event.type === 'fatal') end(event.reason === 'room_not_found' ? { kind: 'notFound' } : { kind: 'failed' });
      else if (event.reason === 'superseded') end({ kind: 'takenOver', renew: true });
      else if (renewed.current || !session) end({ kind: 'expired' });
      else {
        renewed.current = true;
        restart(session.token);
      }
    },
    [leave, end, restart, session],
  );

  const onMessage = useCallback(
    (message: WebViewMessageEvent) => {
      const event = embedEvent(message.nativeEvent.data);
      if (event) onEvent(event);
    },
    [onEvent],
  );

  const open = phase.kind === 'open';
  useFocusEffect(
    useCallback(() => {
      if (!open) return;
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        if (!bridged.current) return false;
        web.current?.injectJavaScript(backScript);
        return true;
      });
      return () => subscription.remove();
    }, [open]),
  );

  const baseUrl = session?.baseUrl ?? '';
  const onNavigate = useCallback(
    (request: ShouldStartLoadRequest) => {
      if (request.isTopFrame === false || staysInRoom(request.url, baseUrl)) return true;
      if (opensOutside(request.url)) void Linking.openURL(request.url).catch(() => undefined);
      return false;
    },
    [baseUrl],
  );

  const ended = phase.kind === 'ended' ? phase.ended : null;
  const takeBack = useCallback(() => restart(ended?.kind === 'takenOver' && ended.renew ? token.current : undefined), [ended, restart]);
  const retry = useCallback(() => restart(ended?.kind === 'expired' ? token.current : undefined), [ended, restart]);

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="kaispace-room">
      <Stack.Screen options={{ gestureEnabled: false }} />
      {ended ? (
        <EndedView ended={ended} onBack={leave} onRetry={retry} onTakeBack={takeBack} />
      ) : session ? (
        <View style={styles.fill}>
          <WebView
            key={attempt}
            ref={web}
            source={{ uri: roomUrl(session.baseUrl, slug) }}
            injectedJavaScriptBeforeContentLoaded={signInScript(session.token)}
            onMessage={onMessage}
            onShouldStartLoadWithRequest={onNavigate}
            onOpenWindow={(event) => {
              if (opensOutside(event.nativeEvent.targetUrl)) void Linking.openURL(event.nativeEvent.targetUrl).catch(() => undefined);
            }}
            onLoadEnd={() => setLoaded(true)}
            onError={() => end({ kind: 'failed' })}
            onHttpError={(event) => {
              if (event.nativeEvent.statusCode >= 500) end({ kind: 'failed' });
            }}
            onRenderProcessGone={() => end({ kind: 'failed' })}
            onContentProcessDidTerminate={() => web.current?.reload()}
            originWhitelist={['https://*']}
            javaScriptEnabled
            domStorageEnabled
            mediaPlaybackRequiresUserAction={false}
            allowsInlineMediaPlayback
            mediaCapturePermissionGrantType="grantIfSameHostElsePrompt"
            setSupportMultipleWindows
            javaScriptCanOpenWindowsAutomatically={false}
            sharedCookiesEnabled={false}
            thirdPartyCookiesEnabled={false}
            allowFileAccess={false}
            allowFileAccessFromFileURLs={false}
            allowUniversalAccessFromFileURLs={false}
            allowsLinkPreview={false}
            allowsBackForwardNavigationGestures={false}
            keyboardDisplayRequiresUserAction={false}
            bounces={false}
            overScrollMode="never"
            pullToRefreshEnabled={false}
            setBuiltInZoomControls={false}
            mixedContentMode="never"
            textZoom={100}
            webviewDebuggingEnabled={__DEV__}
            style={[styles.fill, { backgroundColor: colors.canvas }]}
            testID="kaispace-room-web"
          />
          {loaded ? null : (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.canvas }]}>
              <StateView loading testID="kaispace-room" />
            </View>
          )}
        </View>
      ) : (
        <StateView loading testID="kaispace-room" />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  ended: { flex: 1, justifyContent: 'center', paddingHorizontal: space.lg, gap: space.lg },
  actions: { gap: space.sm, width: '100%', maxWidth: 360, alignSelf: 'center' },
});
