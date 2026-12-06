import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError } from '../../api/odoo';
import { update } from '../../api/resource';
import { useSession } from '../../auth/session';
import { useInRail } from '../../layout/railContext';
import { readableWidth, useWindowClass } from '../../layout/windowClass';
import { radius, space, stroke, useTheme } from '../../theme';
import { Button } from '../../ui/Button';
import { haptic } from '../../ui/haptic';
import { Icon } from '../../ui/icons';
import { Pressable } from '../../ui/Pressable';
import { PushHeader } from '../../ui/PushHeader';
import { Text } from '../../ui/Text';
import { TextField, type TextFieldRef } from '../../ui/TextField';
import { connect, mailboxesPath, type Mailboxes } from './api';
import { ActionBar, useEmailErrorText } from './parts';
import { chooseMailbox } from './store';

const emailCodes = new Set(['email_invalid', 'email_taken', 'body_invalid']);
const passwordCodes = new Set(['password_missing', 'email_login_failed', 'email_login_cooldown']);

export function ConnectScreen({ email: known, inline = false }: { email?: string; inline?: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const inRail = useInRail();
  const card = useWindowClass().windowClass !== 'compact';
  const router = useRouter();
  const { active } = useSession();
  const errorText = useEmailErrorText();
  const [email, setEmail] = useState(known ?? '');
  const [password, setPassword] = useState('');
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const passwordRef = useRef<TextFieldRef>(null);
  const code = failure instanceof ApiError ? failure.code : null;
  const emailError = code && emailCodes.has(code) ? errorText(failure) : null;
  const passwordError = code && passwordCodes.has(code) ? errorText(failure) : null;
  const otherError = failure && !emailError && !passwordError ? errorText(failure) : null;
  const ready = email.trim().length > 0 && password.length > 0;

  const submit = async () => {
    if (!active || busy || !ready) return;
    setBusy(true);
    setFailure(null);
    try {
      const mailbox = await connect(active, email, password);
      setPassword('');
      update<Mailboxes>(`${active.id}:${mailboxesPath}`, (current) => ({
        max_attachment_bytes: current?.max_attachment_bytes ?? 10 * 1024 * 1024,
        mailboxes: [mailbox, ...(current?.mailboxes ?? []).filter((one) => one.id !== mailbox.id)],
      }));
      chooseMailbox(active.id, mailbox.id);
      haptic.send();
      if (inline) return;
      if (router.canGoBack()) router.back();
      else router.replace('/email');
    } catch (error) {
      haptic.error();
      setFailure(error);
      setBusy(false);
    }
  };

  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="email-connect">
      <PushHeader title={t('email.title')} back={!(inline && inRail)} fallback="/work" />
      <KeyboardAvoidingView style={styles.fill} behavior="padding" automaticOffset>
        <ScrollView contentContainerStyle={card ? styles.centre : styles.content} keyboardShouldPersistTaps="handled">
          <View style={card ? [styles.card, { backgroundColor: colors.surface, borderColor: colors.line }] : styles.stack} testID="email-connect-form">
            <View style={styles.heading}>
              <View style={[styles.tile, { backgroundColor: colors.select }]}>
                <Icon name="mail" size={32} color={colors.selectInk} />
              </View>
              <View style={styles.gap} />
              <Text variant="hero" accessibilityRole="header">
                {t('email.connect.title')}
              </Text>
              <Text variant="body" tone="inkSoft">
                {t('email.connect.body')}
              </Text>
            </View>
            <TextField
              label={t('email.connect.address')}
              value={email}
              onChangeText={(next) => {
                setEmail(next);
                if (code && emailCodes.has(code)) setFailure(null);
              }}
              error={emailError}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="username"
              returnKeyType="next"
              onSubmitEditing={() => passwordRef.current?.focus()}
              editable={!busy}
              testID="email-connect-address"
            />
            <TextField
              ref={passwordRef}
              label={t('email.connect.password')}
              value={password}
              onChangeText={(next) => {
                setPassword(next);
                if (code && passwordCodes.has(code)) setFailure(null);
              }}
              error={passwordError}
              secureTextEntry={!shown}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="password"
              textContentType="password"
              returnKeyType="go"
              onSubmitEditing={() => void submit()}
              editable={!busy}
              testID="email-connect-password"
              trailing={
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={shown ? t('email.connect.hidePassword') : t('email.connect.showPassword')}
                  onPress={() => setShown((now) => !now)}
                  style={styles.eye}
                  testID="email-connect-reveal">
                  <Icon name={shown ? 'eye' : 'eyeOff'} size={22} color={colors.inkSoft} />
                </Pressable>
              }
            />
            <View style={[styles.note, { backgroundColor: colors.neutralBand }]}>
              <Icon name="shield" size={20} color={colors.neutralInk} />
              <Text variant="footnote" tone="neutralInk" style={styles.fill}>
                {t('email.connect.private')}
              </Text>
            </View>
            {otherError ? (
              <Text variant="footnote" tone="dangerInk" accessibilityRole="alert" accessibilityLiveRegion="polite" testID="email-connect-error">
                {otherError}
              </Text>
            ) : null}
            {card ? (
              <View style={styles.cardAction}>
                <Button label={t('email.connect.submit')} onPress={() => void submit()} busy={busy} disabled={!ready} style={styles.fill} testID="email-connect-submit" />
              </View>
            ) : null}
          </View>
        </ScrollView>
        {card ? null : (
          <ActionBar>
            <Button label={t('email.connect.submit')} onPress={() => void submit()} busy={busy} disabled={!ready} style={styles.fill} testID="email-connect-submit" />
          </ActionBar>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: space.lg, paddingBottom: space.md, width: '100%', maxWidth: readableWidth, alignSelf: 'center' },
  stack: { gap: space.md },
  centre: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: space.lg },
  card: { width: 460, maxWidth: '100%', gap: space.x10, padding: 28, borderWidth: stroke.thin, borderRadius: radius.fab },
  cardAction: { flexDirection: 'row' },
  heading: { gap: space.xs },
  tile: { width: 52, height: 52, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' },
  gap: { height: space.x6 },
  eye: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', marginRight: space.xs },
  note: { flexDirection: 'row', gap: space.x10, paddingVertical: space.x10, paddingHorizontal: space.md, borderRadius: radius.card },
});
