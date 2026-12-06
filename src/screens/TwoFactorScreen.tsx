import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { failureOf, failureText, type Failure } from '../auth/failure';
import { currentTwoFactor, holdTwoFactor, verifyTwoFactor, type TwoFactor, type TwoFactorAnswer } from '../auth/password';
import { radius, space, useTheme } from '../theme';
import { appBarHeight } from '../ui/AppBar';
import { BackButton } from '../ui/BackButton';
import { Button } from '../ui/Button';
import { haptic } from '../ui/haptic';
import { Pressable } from '../ui/Pressable';
import { Screen } from '../ui/Screen';
import { Switch } from '../ui/Switch';
import { Text } from '../ui/Text';
import { TextField } from '../ui/TextField';
import { FailureNote } from './FailureNote';

const digits = [0, 1, 2, 3, 4, 5];
const codeErrors = new Set(['codeInvalid', 'codeFormat', 'backupCodeUsed', 'twoFactorLocked']);

export function TwoFactorScreen() {
  const [two] = useState(currentTwoFactor);
  useEffect(() => () => holdTwoFactor(null), []);
  if (!two) return <Redirect href="/" />;
  return <TwoFactorForm two={two} />;
}

function TwoFactorForm({ two }: { two: TwoFactor }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const [backup, setBackup] = useState(false);
  const [code, setCode] = useState('');
  const [backupCode, setBackupCode] = useState('');
  const [trust, setTrust] = useState(false);
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);

  const verify = async (answer: TwoFactorAnswer) => {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    try {
      await verifyTwoFactor(two, answer, trust);
      holdTwoFactor(null);
      haptic.send();
      router.dismissTo('/');
    } catch (caught) {
      haptic.error();
      const next = failureOf(caught);
      setFailure(next);
      if (!backup && next.code !== 'twoFactorLocked') setCode('');
    } finally {
      setBusy(false);
    }
  };

  const typeCode = (text: string) => {
    const next = text.replace(/\D/g, '').slice(0, 6);
    setCode(next);
    if (failure) setFailure(null);
    if (next.length === 6) void verify({ code: next });
  };

  const switchMode = () => {
    setBackup((on) => !on);
    setFailure(null);
  };

  const wrong = failure !== null && codeErrors.has(failure.code);
  const active = Math.min(code.length, digits.length - 1);
  const body = backup ? 'twoFactor.backupBody' : two.method === 'email' ? 'twoFactor.emailBody' : 'twoFactor.totpBody';
  const switchLabel = backup ? (two.method === 'email' ? t('twoFactor.useEmail') : t('twoFactor.useApp')) : t('twoFactor.useBackup');

  return (
    <Screen
      scroll
      background="surface"
      contentStyle={styles.content}
      testID="two-factor"
      header={
        <SafeAreaView edges={['top']} style={{ backgroundColor: colors.surface }}>
          <View style={styles.bar}>
            <BackButton />
          </View>
        </SafeAreaView>
      }>
      <Text variant="hero" accessibilityRole="header" testID="two-factor-title">
        {t('twoFactor.title')}
      </Text>
      <Text tone="inkSoft">{t(body, { email: two.login })}</Text>
      <View style={styles.bodyGap} />
      {backup ? (
        <TextField
          label={t('twoFactor.backupLabel')}
          value={backupCode}
          onChangeText={(next) => {
            setBackupCode(next);
            if (failure) setFailure(null);
          }}
          invalid={wrong}
          autoCapitalize="characters"
          autoCorrect={false}
          autoFocus
          returnKeyType="go"
          onSubmitEditing={() => void verify({ backupCode })}
          editable={!busy}
          testID="two-factor-backup"
        />
      ) : (
        <View style={styles.codeRow}>
          {digits.map((index) => {
            const current = focused && index === active;
            const edge = wrong ? colors.danger : current ? colors.primary : colors.line;
            return (
              <View
                key={index}
                importantForAccessibility="no-hide-descendants"
                accessibilityElementsHidden
                style={[styles.digit, { backgroundColor: colors.surface, borderColor: edge, borderWidth: wrong || current ? 2 : 1 }]}>
                <Text variant="hero" style={styles.digitText}>
                  {code[index] ?? ''}
                </Text>
              </View>
            );
          })}
          <TextInput
            value={code}
            onChangeText={typeCode}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            maxLength={6}
            autoFocus
            caretHidden
            editable={!busy}
            selectionColor="transparent"
            accessibilityLabel={t('twoFactor.codeLabel')}
            style={styles.codeInput}
            testID="two-factor-code"
          />
        </View>
      )}
      {failure ? <FailureNote text={failureText(t, failure)} testID="two-factor-error" /> : null}
      {two.backupCodes ? (
        <View style={styles.backupRow}>
          <Pressable accessibilityRole="button" onPress={switchMode} disabled={busy} style={styles.backupButton} testID="two-factor-switch">
            <Text variant="button" tone="primary">
              {switchLabel}
            </Text>
          </Pressable>
        </View>
      ) : null}
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel={t('twoFactor.trust')}
        accessibilityHint={t('twoFactor.trustDetail')}
        accessibilityState={{ checked: trust, disabled: busy }}
        disabled={busy}
        onPress={() => setTrust((on) => !on)}
        style={styles.trust}
        testID="two-factor-trust">
        <View style={styles.trustText}>
          <Text variant="row">{t('twoFactor.trust')}</Text>
          <Text variant="footnote" tone="inkSoft">
            {t('twoFactor.trustDetail')}
          </Text>
        </View>
        <Switch value={trust} testID="two-factor-trust-switch" />
      </Pressable>
      <View style={styles.fill} />
      <Button
        label={t('twoFactor.verify')}
        busy={busy}
        onPress={() => void verify(backup ? { backupCode } : { code })}
        testID="two-factor-verify"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  bar: { height: appBarHeight, flexDirection: 'row', alignItems: 'center', paddingLeft: 2 },
  content: { paddingHorizontal: space.x20, paddingTop: space.sm, paddingBottom: space.xxl + 2, gap: space.x10 },
  bodyGap: { height: space.x6 },
  codeRow: { flexDirection: 'row', gap: space.sm },
  digit: { flex: 1, height: 60, borderRadius: radius.field, alignItems: 'center', justifyContent: 'center' },
  digitText: { fontVariant: ['tabular-nums'] },
  codeInput: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, color: 'transparent', backgroundColor: 'transparent' },
  backupRow: { flexDirection: 'row' },
  backupButton: { minHeight: 48, borderRadius: radius.field, paddingHorizontal: space.x18, justifyContent: 'center' },
  trust: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48 },
  trustText: { flex: 1, gap: 2 },
  fill: { flexGrow: 1 },
});
