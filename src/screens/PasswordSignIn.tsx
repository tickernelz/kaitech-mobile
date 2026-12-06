import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { failureOf, failureText, type Failure } from '../auth/failure';
import { defaultEndpoint, holdTwoFactor, requestPasswordReset, signInWithPassword, type Endpoint } from '../auth/password';
import { completeSignIn, takeStashedCallback } from '../auth/signIn';
import { useLanguage } from '../i18n';
import { useWindowClass } from '../layout/windowClass';
import { radius, space, stroke, useTheme } from '../theme';
import { Button } from '../ui/Button';
import { haptic } from '../ui/haptic';
import { IconButton } from '../ui/IconButton';
import { KMark } from '../ui/KMark';
import { Pressable } from '../ui/Pressable';
import { Screen } from '../ui/Screen';
import { Sheet } from '../ui/Sheet';
import { Text } from '../ui/Text';
import { TextField, type TextFieldRef } from '../ui/TextField';
import { FailureNote } from './FailureNote';
import { serverLabel } from './serverLabel';

const loginCodes = new Set(['credentialsInvalid', 'loginMissing', 'accountLocked']);
const passwordCodes = new Set(['credentialsInvalid', 'passwordMissing']);

type Props = {
  endpoint: Endpoint;
  initialLogin?: string;
  onDone: () => void;
  onOtherServer?: () => void;
  onUnsupported?: () => Promise<unknown>;
};

export function PasswordSignIn({ endpoint, initialLogin = '', onDone, onOtherServer, onUnsupported }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const wide = useWindowClass().windowClass !== 'compact';
  const router = useRouter();
  const { language } = useLanguage();
  const [login, setLogin] = useState(initialLogin);
  const [password, setPassword] = useState('');
  const [reveal, setReveal] = useState(false);
  const [stashed] = useState(takeStashedCallback);
  const [busy, setBusy] = useState(stashed !== null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [forgot, setForgot] = useState(false);
  const [canPair] = useState(() => defaultEndpoint()?.origin === endpoint.origin);
  const passwordRef = useRef<TextFieldRef>(null);
  const done = useRef(onDone);

  useEffect(() => {
    done.current = onDone;
  }, [onDone]);

  useEffect(() => {
    if (!stashed) return;
    completeSignIn(stashed)
      .then(() => done.current())
      .catch((caught: unknown) => setFailure(failureOf(caught)))
      .finally(() => setBusy(false));
  }, [stashed]);

  const edit = (set: (next: string) => void) => (next: string) => {
    set(next);
    if (failure) setFailure(null);
  };

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    try {
      const outcome = await signInWithPassword(endpoint, login, password, language).catch(async (caught: unknown) => {
        if (!onUnsupported || failureOf(caught).code !== 'unsupported') throw caught;
        await onUnsupported();
        return null;
      });
      setPassword('');
      if (outcome && 'twoFactor' in outcome) {
        holdTwoFactor(outcome.twoFactor);
        router.push('/two-factor');
      } else {
        haptic.send();
        done.current();
      }
    } catch (caught) {
      haptic.error();
      setFailure(failureOf(caught));
    } finally {
      setBusy(false);
    }
  };

  const server = serverLabel(endpoint.origin);
  const code = failure?.code;

  const form = (
    <>
      <View style={styles.head}>
        <KMark size={52} />
        <View style={styles.markGap} />
        <Text variant="hero" accessibilityRole="header" testID="password-sign-in-title">
          {t('passwordSignIn.title')}
        </Text>
        <Text tone="inkSoft">{t('passwordSignIn.body')}</Text>
      </View>
      <View style={styles.headGap} />
      <TextField
        label={t('passwordSignIn.emailLabel')}
        value={login}
        onChangeText={edit(setLogin)}
        invalid={code !== undefined && loginCodes.has(code)}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        keyboardType="email-address"
        textContentType="username"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => passwordRef.current?.focus()}
        editable={!busy}
        testID="password-sign-in-email"
      />
      <TextField
        ref={passwordRef}
        label={t('passwordSignIn.passwordLabel')}
        value={password}
        onChangeText={edit(setPassword)}
        invalid={code !== undefined && passwordCodes.has(code)}
        secureTextEntry={!reveal}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
        editable={!busy}
        testID="password-sign-in-password"
        trailing={
          <IconButton
            icon={reveal ? 'eye' : 'eyeOff'}
            label={reveal ? t('passwordSignIn.hidePassword') : t('passwordSignIn.showPassword')}
            color={colors.inkSoft}
            onPress={() => setReveal((shown) => !shown)}
            testID="password-sign-in-reveal"
          />
        }
      />
      {failure ? <FailureNote text={failureText(t, failure)} testID="password-sign-in-error" /> : null}
      <View style={styles.forgotRow}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setForgot(true)}
          disabled={busy}
          style={styles.forgot}
          hitSlop={{ left: space.sm, right: space.sm }}
          testID="password-sign-in-forgot">
          <Text variant="button" tone="primary">
            {t('passwordSignIn.forgot')}
          </Text>
        </Pressable>
      </View>
      <Button label={t('passwordSignIn.submit')} busy={busy} onPress={() => void submit()} testID="password-sign-in-submit" />
      {canPair ? (
        <>
          <View style={styles.divider} importantForAccessibility="no-hide-descendants">
            <View style={[styles.rule, { backgroundColor: colors.line }]} />
            <Text variant="footnote" tone="inkFaint">
              {t('passwordSignIn.or')}
            </Text>
            <View style={[styles.rule, { backgroundColor: colors.line }]} />
          </View>
          <Button
            kind="outline"
            icon="qrScan"
            label={t('passwordSignIn.scan', { server })}
            disabled={busy}
            onPress={() => router.push('/connect-phone')}
            testID="password-sign-in-scan"
          />
        </>
      ) : null}
    </>
  );

  return (
    <Screen scroll background={wide ? 'canvas' : 'surface'} contentStyle={wide ? styles.centre : styles.content} testID="password-sign-in">
      {wide ? <View style={styles.fill} /> : null}
      {wide ? (
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]} testID="password-sign-in-card">
          {form}
        </View>
      ) : (
        form
      )}
      <View style={styles.fill} />
      <Text variant="callout" tone="inkSoft" style={styles.help}>
        {t('passwordSignIn.help')}
      </Text>
      {onOtherServer ? (
        <Button kind="plain" label={t('signIn.otherServer')} disabled={busy} onPress={onOtherServer} testID="password-sign-in-other-server" />
      ) : null}
      {forgot ? <ForgotPasswordSheet endpoint={endpoint} initialLogin={login} onClose={() => setForgot(false)} /> : null}
    </Screen>
  );
}

function ForgotPasswordSheet({ endpoint, initialLogin, onClose }: { endpoint: Endpoint; initialLogin: string; onClose: () => void }) {
  const { t } = useTranslation();
  const [login, setLogin] = useState(initialLogin);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);

  const send = async () => {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    try {
      await requestPasswordReset(endpoint, login);
      haptic.send();
      setSent(login.trim());
    } catch (caught) {
      haptic.error();
      setFailure(failureOf(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      title={t('forgotPassword.title')}
      onClose={onClose}
      gap={space.x14}
      testID="forgot-password"
      footer={
        sent ? (
          <Button label={t('forgotPassword.done')} onPress={onClose} testID="forgot-password-done" />
        ) : (
          <Button label={t('forgotPassword.send')} busy={busy} onPress={() => void send()} testID="forgot-password-send" />
        )
      }>
      {sent ? (
        <Text tone="inkSoft" accessibilityLiveRegion="polite" testID="forgot-password-sent">
          {t('forgotPassword.sentBody', { email: sent })}
        </Text>
      ) : (
        <>
          <Text tone="inkSoft">{t('forgotPassword.body')}</Text>
          <TextField
            label={t('passwordSignIn.emailLabel')}
            value={login}
            onChangeText={(next) => {
              setLogin(next);
              if (failure) setFailure(null);
            }}
            invalid={failure?.code === 'loginMissing'}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            keyboardType="email-address"
            textContentType="username"
            returnKeyType="send"
            onSubmitEditing={() => void send()}
            editable={!busy}
            testID="forgot-password-email"
          />
          {failure ? <FailureNote text={failureText(t, failure)} testID="forgot-password-error" /> : null}
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: space.x20, paddingTop: space.x20 + space.sm, paddingBottom: space.xl, gap: space.x14 },
  head: { gap: space.xs },
  markGap: { height: space.x10 },
  headGap: { height: space.xs },
  forgotRow: { flexDirection: 'row', justifyContent: 'flex-end' },
  forgot: { minHeight: 48, justifyContent: 'center' },
  divider: { flexDirection: 'row', alignItems: 'center', gap: space.x10 },
  rule: { flex: 1, height: stroke.thin },
  fill: { flexGrow: 1 },
  help: { textAlign: 'center' },
  centre: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: space.md, paddingHorizontal: space.x20, paddingTop: space.xxl, paddingBottom: space.xl },
  card: { width: 440, maxWidth: '100%', gap: space.x10, padding: space.xxl, borderWidth: stroke.thin, borderRadius: radius.fab },
});
