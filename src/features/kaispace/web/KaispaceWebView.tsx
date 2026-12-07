import { useCallback, useState, type ComponentRef, type RefObject } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';
import { useTheme } from '../../../theme';
import { StateView } from '../../../ui/Blocks';
import { embedEvent, opensOutside, staysInRoom, type EmbedEvent } from './embed';

export type KaispaceWebRef = ComponentRef<typeof WebView>;

export function KaispaceWebView({
  webRef,
  uri,
  script,
  baseUrl,
  sharedCookies = false,
  onEvent,
  onFailed,
  testID,
  stateTestID,
}: {
  webRef: RefObject<KaispaceWebRef | null>;
  uri: string;
  script: string;
  baseUrl: string;
  sharedCookies?: boolean;
  onEvent: (event: EmbedEvent) => void;
  onFailed: () => void;
  testID: string;
  stateTestID: string;
}) {
  const { colors } = useTheme();
  const [loaded, setLoaded] = useState(false);

  const onMessage = useCallback(
    (message: WebViewMessageEvent) => {
      const event = embedEvent(message.nativeEvent.data);
      if (event) onEvent(event);
    },
    [onEvent],
  );

  const onNavigate = useCallback(
    (request: ShouldStartLoadRequest) => {
      if (request.isTopFrame === false || staysInRoom(request.url, baseUrl)) return true;
      if (opensOutside(request.url)) void Linking.openURL(request.url).catch(() => undefined);
      return false;
    },
    [baseUrl],
  );

  return (
    <View style={styles.fill}>
      <WebView
        ref={webRef}
        source={{ uri }}
        injectedJavaScriptBeforeContentLoaded={script}
        onMessage={onMessage}
        onShouldStartLoadWithRequest={onNavigate}
        onOpenWindow={(event) => {
          if (opensOutside(event.nativeEvent.targetUrl)) void Linking.openURL(event.nativeEvent.targetUrl).catch(() => undefined);
        }}
        onLoadEnd={() => setLoaded(true)}
        onError={onFailed}
        onHttpError={(event) => {
          if (event.nativeEvent.statusCode >= 500) onFailed();
        }}
        onRenderProcessGone={onFailed}
        onContentProcessDidTerminate={() => webRef.current?.reload()}
        originWhitelist={['https://*']}
        javaScriptEnabled
        domStorageEnabled
        mediaPlaybackRequiresUserAction={false}
        allowsInlineMediaPlayback
        mediaCapturePermissionGrantType="grantIfSameHostElsePrompt"
        setSupportMultipleWindows
        javaScriptCanOpenWindowsAutomatically={false}
        sharedCookiesEnabled={sharedCookies}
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
        testID={testID}
      />
      {loaded ? null : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.canvas }]}>
          <StateView loading testID={stateTestID} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
