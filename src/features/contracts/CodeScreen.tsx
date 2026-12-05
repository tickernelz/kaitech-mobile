import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError } from '../../api/odoo';
import { invalidate, update } from '../../api/resource';
import { useSession } from '../../auth/session';
import { useLanguage } from '../../i18n';
import { readableWidth } from '../../layout/windowClass';
import { radius, space, stroke, useTheme } from '../../theme';
import { Button } from '../../ui/Button';
import { inform } from '../../ui/dialog';
import { haptic } from '../../ui/haptic';
import { Pressable } from '../../ui/Pressable';
import { PushHeader } from '../../ui/PushHeader';
import { Text } from '../../ui/Text';
import { codeLength, confirmCode, detailPath, listPath, resendCode, type Challenge, type Contract } from './api';
import { contractError, restartCodes, settledCodes } from './errors';
import { clock, digitsOf, secondsUntil } from './format';
import { ActionBar } from './parts';
import { signHref } from './ReadScreen';

function useNow(until: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (until <= Date.now()) return;
    const timer = setInterval(() => {
      const at = Date.now();
      setNow(at);
      if (at >= until) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [until]);
  return now;
}

function latest(...values: (string | null)[]): number {
  return Math.max(0, ...values.map((value) => (value ? Date.parse(value) || 0 : 0)));
}

export function CodeScreen({ id, start }: { id: number; start: Challenge }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { language } = useLanguage();
  const { active } = useSession();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [challenge, setChallenge] = useState(start);
  const [code, setCode] = useState('');
  const [focused, setFocused] = useState(true);
  const [wrong, setWrong] = useState<number | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState<'confirm' | 'resend' | null>(null);
  const now = useNow(latest(challenge.resendAfter, challenge.expiresAt));
  const resendIn = secondsUntil(challenge.resendAfter, now);
  const expiresIn = secondsUntil(challenge.expiresAt, now);
  const expired = challenge.expiresAt !== null && expiresIn === 0;
  const length = challenge.length || codeLength;
  const ready = code.length === length && !expired;

  const stop = async (error: ApiError, title: string) => {
    if (!active) return;
    invalidate(`${active.id}:${detailPath(id)}`);
    invalidate(`${active.id}:${listPath}`);
    await inform({ title, body: contractError(error, t), testID: 'contract-code-closed' });
  };

  const fail = async (error: unknown) => {
    haptic.error();
    if (error instanceof ApiError && settledCodes.has(error.code)) {
      await stop(error, t('contracts.cannotSign'));
      router.dismissTo({ pathname: '/contracts/[id]', params: { id: String(id) } });
      return;
    }
    if (error instanceof ApiError && restartCodes.has(error.code)) {
      await stop(error, t('contracts.startAgain'));
      router.replace(signHref(id));
      return;
    }
    if (error instanceof ApiError && error.code === 'code_wrong') {
      setWrong(typeof error.body?.attempts_left === 'number' ? error.body.attempts_left : 0);
      setFailure(null);
      return;
    }
    setFailure(contractError(error, t));
  };

  const confirm = async () => {
    if (!active || busy || !ready) return;
    setBusy('confirm');
    setFailure(null);
    try {
      const signed = await confirmCode(active, id, challenge.id, code);
      update<Contract>(`${active.id}:${detailPath(id)}`, () => signed);
      invalidate(`${active.id}:${listPath}`);
      haptic.send();
      router.dismissTo({ pathname: '/contracts/[id]', params: { id: String(id) } });
    } catch (error) {
      await fail(error);
    } finally {
      setBusy(null);
    }
  };

  const resend = async () => {
    if (!active || busy) return;
    setBusy('resend');
    setFailure(null);
    try {
      const next = await resendCode(active, id, challenge.id);
      setChallenge(next);
      router.setParams({ challenge: String(next.id), expires: next.expiresAt ?? undefined, resend: next.resendAfter ?? undefined });
      setCode('');
      setWrong(null);
      haptic.tick();
      input.current?.focus();
    } catch (error) {
      await fail(error);
    } finally {
      setBusy(null);
    }
  };

  const edge = (index: number) => {
    if (wrong !== null) return { borderColor: colors.danger, borderWidth: 2 };
    if (focused && index === Math.min(code.length, length - 1)) return { borderColor: colors.primary, borderWidth: 2 };
    return { borderColor: colors.line, borderWidth: stroke.thin };
  };

  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="contract-code">
      <PushHeader title={t('contracts.codeTitle')} fallback="/contracts" />
      <View style={styles.content}>
        <Text variant="hero" accessibilityRole="header">
          {t('contracts.codeHeading')}
        </Text>
        <Text variant="body" tone="inkSoft" testID="contract-code-sent">
          {t('contracts.codeSent', { email: challenge.emailMasked, digits: length })}
        </Text>
        <Pressable accessible={false} onPress={() => input.current?.focus()} style={styles.boxes}>
          {Array.from({ length }, (_, index) => (
            <View key={index} style={[styles.digit, { backgroundColor: colors.surface }, edge(index)]} importantForAccessibility="no-hide-descendants" testID={`contract-code-digit-${index}`}>
              <Text variant="hero" style={styles.number}>
                {code[index] ?? ''}
              </Text>
            </View>
          ))}
          <TextInput
            ref={input}
            value={code}
            onChangeText={(next) => {
              setCode(digitsOf(next, length));
              setWrong(null);
              setFailure(null);
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onSubmitEditing={() => void confirm()}
            autoFocus
            caretHidden
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            maxLength={length}
            accessibilityLabel={t('contracts.codeLabel', { digits: length })}
            style={[StyleSheet.absoluteFill, styles.hidden]}
            testID="contract-code-input"
          />
        </Pressable>
        {wrong !== null ? (
          <Text variant="footnote" tone="dangerInk" accessibilityRole="alert" testID="contract-code-wrong">
            {t('contracts.codeWrong', { count: wrong })}
          </Text>
        ) : null}
        {expired && wrong === null ? (
          <Text variant="footnote" tone="dangerInk" accessibilityRole="alert" testID="contract-code-expired">
            {t('contracts.codeExpired')}
          </Text>
        ) : null}
        {failure ? (
          <Text variant="footnote" tone="dangerInk" accessibilityRole="alert" testID="contract-code-error">
            {failure}
          </Text>
        ) : null}
        <View style={styles.resend}>
          {resendIn > 0 ? (
            <Text variant="footnote" tone="inkSoft" testID="contract-code-wait">
              {t('contracts.resendIn', { time: clock(resendIn, language) })}
            </Text>
          ) : (
            <Button kind="plain" label={t('contracts.resend')} onPress={() => void resend()} busy={busy === 'resend'} disabled={busy !== null} testID="contract-code-resend" />
          )}
        </View>
      </View>
      <ActionBar testID="contract-code-actions">
        <Button icon={ready ? 'contract' : undefined} label={t('contracts.sign')} onPress={() => void confirm()} disabled={!ready || busy === 'resend'} busy={busy === 'confirm'} style={styles.fill} testID="contract-code-confirm" />
      </ActionBar>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flex: 1, paddingHorizontal: space.lg, paddingTop: space.lg, gap: space.x10, width: '100%', maxWidth: readableWidth, alignSelf: 'center' },
  boxes: { flexDirection: 'row', gap: space.sm, marginTop: space.xs },
  digit: { flex: 1, height: 60, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' },
  number: { fontVariant: ['tabular-nums'] },
  hidden: { opacity: 0.02, color: 'transparent' },
  resend: { flexDirection: 'row', minHeight: 48, alignItems: 'center' },
});
