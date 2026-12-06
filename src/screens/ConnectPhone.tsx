import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { Redirect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { failureOf, failureText, type Failure } from '../auth/failure';
import { defaultEndpoint, pairPhone, pairTarget, type Endpoint } from '../auth/password';
import { useLanguage } from '../i18n';
import { radius, space, useTheme } from '../theme';
import { appBarHeight } from '../ui/AppBar';
import { Button } from '../ui/Button';
import { haptic } from '../ui/haptic';
import { IconButton } from '../ui/IconButton';
import { useBottomInset } from '../ui/insets';
import { Sheet, SheetHandle } from '../ui/Sheet';
import { Text } from '../ui/Text';
import { TextField } from '../ui/TextField';
import { FailureNote } from './FailureNote';
import { serverLabel } from './serverLabel';

const fullFrame = 230;
const smallestFrame = 140;
const retryScanMs = 2500;
const steps = ['step1', 'step2', 'step3'] as const;

export function ConnectPhone() {
  const [home] = useState(defaultEndpoint);
  if (!home) return <Redirect href="/" />;
  return <Scanner home={home} />;
}

function Scanner({ home }: { home: Endpoint }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { language } = useLanguage();
  const { height } = useWindowDimensions();
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [manual, setManual] = useState(false);
  const [sheetHeight, setSheetHeight] = useState(0);
  const handled = useRef(false);
  const lastFailed = useRef<{ text: string; at: number } | null>(null);
  const bottomInset = useBottomInset(space.x20);
  const { top } = useSafeAreaInsets();
  const server = serverLabel(home.origin);
  const granted = permission?.granted === true;

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain && permission.status === 'undetermined') void requestPermission();
  }, [permission, requestPermission]);

  const connect = async (text: string) => {
    setBusy(true);
    setFailure(null);
    try {
      await pairPhone(pairTarget(text, home), language);
      haptic.send();
      router.dismissTo('/');
    } catch (caught) {
      haptic.error();
      lastFailed.current = { text, at: Date.now() };
      setFailure(failureOf(caught));
      throw caught;
    } finally {
      setBusy(false);
    }
  };

  const scanned = ({ data }: BarcodeScanningResult) => {
    if (handled.current || busy || manual) return;
    const last = lastFailed.current;
    if (last && last.text === data && Date.now() - last.at < retryScanMs * 4) return;
    handled.current = true;
    void connect(data)
      .catch(() => undefined)
      .finally(() => {
        setTimeout(() => {
          handled.current = false;
        }, retryScanMs);
      });
  };

  const allowCamera = () => {
    if (permission?.canAskAgain) void requestPermission();
    else void Linking.openSettings();
  };

  const room = height - top - sheetHeight - appBarHeight - space.xxxl * 2 - 18;
  const frame = Math.max(smallestFrame, Math.min(fullFrame, room));

  return (
    <View style={[styles.fill, { backgroundColor: colors.camera }]} testID="connect-phone">
      <StatusBar style="light" />
      <SafeAreaView edges={['top']} style={styles.fill}>
        <View style={styles.bar}>
          <IconButton icon="close" label={t('connectPhone.close')} color={colors.onCamera} onPress={() => router.back()} testID="connect-phone-close" />
          <Text variant="headline" accessibilityRole="header" style={[styles.title, { color: colors.onCamera }]} numberOfLines={1}>
            {t('connectPhone.title')}
          </Text>
          {granted ? (
            <IconButton
              icon="flash"
              label={torch ? t('connectPhone.lightOff') : t('connectPhone.lightOn')}
              color={colors.onCamera}
              onPress={() => setTorch((on) => !on)}
              testID="connect-phone-light"
            />
          ) : null}
        </View>
        <View style={styles.stage}>
          <View style={[styles.frame, { width: frame, height: frame, borderColor: colors.onCamera }]} testID="connect-phone-frame">
            {granted ? (
              <CameraView
                style={styles.camera}
                facing="back"
                enableTorch={torch}
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={busy || manual ? undefined : scanned}
                testID="connect-phone-camera"
              />
            ) : permission ? (
              <View style={styles.blocked}>
                <Text variant="callout" style={[styles.center, { color: colors.onCamera }]}>
                  {t('connectPhone.cameraNeeded')}
                </Text>
                <Button kind="secondary" height={40} label={t('connectPhone.allowCamera')} onPress={allowCamera} testID="connect-phone-allow" />
              </View>
            ) : null}
          </View>
          <Text variant="footnote" style={[styles.center, { color: colors.onCamera }]}>
            {busy ? t('connectPhone.connecting') : t('connectPhone.aim', { server })}
          </Text>
        </View>
      </SafeAreaView>
      <View
        onLayout={(event) => setSheetHeight(event.nativeEvent.layout.height)}
        style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: bottomInset }]}
        testID="connect-phone-sheet">
        <SheetHandle gap={space.x14} />
        <Text variant="hero" accessibilityRole="header">
          {t('connectPhone.sheetTitle')}
        </Text>
        <View style={styles.steps}>
          {steps.map((step, index) => (
            <View key={step} style={styles.step}>
              <View style={[styles.number, { backgroundColor: colors.select }]} importantForAccessibility="no-hide-descendants">
                <Text variant="label" tone="selectInk">
                  {index + 1}
                </Text>
              </View>
              <Text variant="callout" tone="inkSoft" style={styles.stepText}>
                {t(`connectPhone.${step}`, { server })}
              </Text>
            </View>
          ))}
        </View>
        {failure && !manual ? <FailureNote text={failureText(t, failure)} testID="connect-phone-error" /> : null}
        <Button
          kind="outline"
          icon="keyboard"
          label={t('connectPhone.manual')}
          disabled={busy}
          onPress={() => {
            setFailure(null);
            setManual(true);
          }}
          testID="connect-phone-manual"
        />
      </View>
      {manual ? <ManualCodeSheet server={server} busy={busy} failure={failure} onConnect={connect} onClose={() => setManual(false)} onEdit={() => setFailure(null)} /> : null}
    </View>
  );
}

function ManualCodeSheet({
  server,
  busy,
  failure,
  onConnect,
  onClose,
  onEdit,
}: {
  server: string;
  busy: boolean;
  failure: Failure | null;
  onConnect: (code: string) => Promise<void>;
  onClose: () => void;
  onEdit: () => void;
}) {
  const { t } = useTranslation();
  const [code, setCode] = useState('');
  const send = () => void onConnect(code).catch(() => undefined);
  return (
    <Sheet
      title={t('connectPhone.manualTitle')}
      onClose={onClose}
      gap={space.x14}
      testID="connect-phone-code"
      footer={<Button label={t('connectPhone.connect')} busy={busy} onPress={send} testID="connect-phone-code-send" />}>
      <Text tone="inkSoft">{t('connectPhone.manualBody', { server })}</Text>
      <TextField
        label={t('connectPhone.codeLabel')}
        value={code}
        onChangeText={(next) => {
          setCode(next);
          onEdit();
        }}
        invalid={failure !== null}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        autoFocus
        maxLength={13}
        returnKeyType="go"
        onSubmitEditing={send}
        editable={!busy}
        testID="connect-phone-code-field"
      />
      {failure ? <FailureNote text={failureText(t, failure)} testID="connect-phone-code-error" /> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bar: { height: appBarHeight, flexDirection: 'row', alignItems: 'center', paddingLeft: space.x6, paddingRight: space.x6 },
  title: { flex: 1, paddingLeft: space.xs },
  stage: { alignItems: 'center', paddingTop: space.xxxl, gap: space.x14 },
  frame: { borderWidth: 2, borderRadius: radius.field, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  camera: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  blocked: { padding: space.lg, gap: space.md, alignItems: 'center' },
  center: { textAlign: 'center' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingTop: space.x10,
    paddingHorizontal: space.lg,
    gap: space.x14,
  },
  steps: { gap: space.x10 },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: space.x10 },
  number: { width: 24, height: 24, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  stepText: { flex: 1, paddingTop: 2 },
});
