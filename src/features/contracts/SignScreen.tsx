import { useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError } from '../../api/odoo';
import { invalidate } from '../../api/resource';
import { useSession } from '../../auth/session';
import { readableWidth } from '../../layout/windowClass';
import { space, useTheme } from '../../theme';
import { StateView } from '../../ui/Blocks';
import { useAlive } from '../../ui/useAlive';
import { Button } from '../../ui/Button';
import { inform } from '../../ui/dialog';
import { haptic } from '../../ui/haptic';
import { PushHeader } from '../../ui/PushHeader';
import { Text } from '../../ui/Text';
import { detailPath, listPath, maxSignatureBytes, startSigning, type Challenge } from './api';
import { useContract } from './DetailScreen';
import { contractError, settledCodes } from './errors';
import { inkLength, minInk } from './format';
import { ActionBar } from './parts';
import { SignaturePad, type SignaturePadHandle } from './SignaturePad';

export function codeHref(id: number, challenge: Challenge) {
  return {
    pathname: '/contracts/[id]/code' as const,
    params: { id: String(id), challenge: String(challenge.id), email: challenge.emailMasked, expires: challenge.expiresAt ?? '', resend: challenge.resendAfter ?? '' },
  };
}

export function base64Bytes(base64: string): number {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

export function SignScreen({ id, consented }: { id: number; consented: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const alive = useAlive();
  const { active } = useSession();
  const contract = useContract(id);
  const pad = useRef<SignaturePadHandle>(null);
  const [strokes, setStrokes] = useState<number[][]>([]);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const data = contract.data;
  const inked = inkLength(strokes) >= minInk;
  const addStroke = useCallback((points: number[]) => {
    setStrokes((was) => [...was, points]);
    setFailure(null);
  }, []);

  const send = async () => {
    if (!active || !data || busy || !inked) return;
    setBusy(true);
    setFailure(null);
    try {
      const picture = await pad.current?.picture();
      if (!picture || base64Bytes(picture) > maxSignatureBytes) throw new ApiError('signature_invalid', 400);
      const challenge = await startSigning(active, id, picture);
      if (!alive()) return;
      haptic.tick();
      router.replace(codeHref(id, challenge));
    } catch (error) {
      haptic.error();
      const said = contractError(error, t);
      if (error instanceof ApiError && settledCodes.has(error.code)) {
        invalidate(`${active.id}:${detailPath(id)}`);
        invalidate(`${active.id}:${listPath}`);
        await inform({ title: t('contracts.cannotSign'), body: said, testID: 'contract-sign-closed' });
        router.dismissTo({ pathname: '/contracts/[id]', params: { id: String(id) } });
        return;
      }
      setFailure(said);
    } finally {
      setBusy(false);
    }
  };

  if (!consented || (data && !data.may.sign)) {
    return (
      <SafeAreaView edges={['left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="contract-sign">
        <PushHeader title={t('contracts.signTitle')} fallback="/contracts" />
        <StateView empty={{ title: t(consented ? 'contracts.cannotSign' : 'contracts.consentFirst'), icon: 'contract' }} testID="contract-sign" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="contract-sign">
      <PushHeader title={t('contracts.signTitle')} subtitle={data?.number || undefined} fallback="/contracts" />
      <View style={styles.content}>
        <Text variant="body" tone="inkSoft">
          {t('contracts.drawHint')}
        </Text>
        <SignaturePad ref={pad} strokes={strokes} onStroke={addStroke} testID="contract-pad" />
        <View style={styles.redo}>
          <Button
            kind="plain"
            icon="undo"
            label={t('contracts.redo')}
            disabled={!strokes.length || busy}
            onPress={() => {
              haptic.tick();
              setStrokes([]);
              setFailure(null);
            }}
            testID="contract-pad-redo"
          />
        </View>
        {failure ? (
          <Text variant="footnote" tone="dangerInk" accessibilityRole="alert" testID="contract-sign-error">
            {failure}
          </Text>
        ) : null}
      </View>
      <ActionBar testID="contract-sign-actions">
        <Button label={t('contracts.sendCode')} onPress={() => void send()} disabled={!inked || !data} busy={busy} style={styles.fill} testID="contract-send-code" />
      </ActionBar>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flex: 1, paddingHorizontal: space.lg, paddingTop: space.lg, gap: space.x10, width: '100%', maxWidth: readableWidth, alignSelf: 'center' },
  redo: { flexDirection: 'row', justifyContent: 'flex-end' },
});
