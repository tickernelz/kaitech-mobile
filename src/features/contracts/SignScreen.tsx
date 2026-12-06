import { useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError } from '../../api/odoo';
import { invalidate } from '../../api/resource';
import { useSession } from '../../auth/session';
import { paneWidth, readableWidth, useWindowClass } from '../../layout/windowClass';
import { Icon } from '../../ui/icons';
import { radius, space, stroke, useTheme } from '../../theme';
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
import { ActionBar, DataRow, Group } from './parts';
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
  const split = useWindowClass().windowClass === 'expanded';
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

  const redo = (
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
  );
  const failed = failure ? (
    <Text variant="footnote" tone="dangerInk" accessibilityRole="alert" testID="contract-sign-error">
      {failure}
    </Text>
  ) : null;
  const sendButton = <Button label={t('contracts.sendCode')} onPress={() => void send()} disabled={!inked || !data} busy={busy} style={styles.fill} testID="contract-send-code" />;

  if (split) {
    return (
      <SafeAreaView edges={['left', 'right']} style={[styles.fill, styles.row, { backgroundColor: colors.canvas }]} testID="contract-sign">
        <View style={styles.fill}>
          <PushHeader title={data?.number || t('contracts.title')} subtitle={data?.title || undefined} fallback="/contracts" />
          <ScrollView contentContainerStyle={styles.document} testID="contract-sign-document">
            {data ? (
              <View style={[styles.page, { backgroundColor: colors.surface, borderColor: colors.line }]}>
                {data.clauses.map((clause) => (
                  <View key={clause.number} style={styles.clause} testID={`contract-sign-clause-${clause.number}`}>
                    <Text variant="row" accessibilityRole="header">
                      {clause.title ? t('contracts.clauseTitle', { number: clause.number, title: clause.title }) : t('contracts.clauseNumber', { number: clause.number })}
                    </Text>
                    {clause.body ? <Text variant="body" selectable>{clause.body}</Text> : null}
                  </View>
                ))}
              </View>
            ) : (
              <StateView loading={contract.loading || contract.error === undefined} error={contract.error} onRetry={() => void contract.refresh()} testID="contract-sign-document" />
            )}
          </ScrollView>
        </View>
        <View style={{ width: paneWidth.side, backgroundColor: colors.surface }} testID="contract-sign-pane">
          <PushHeader title={t('contracts.signTitle')} back={false} />
          <ScrollView contentContainerStyle={styles.sideBody} keyboardShouldPersistTaps="handled">
            <SignaturePad ref={pad} strokes={strokes} onStroke={addStroke} height={170} testID="contract-pad" />
            {redo}
            <Group testID="contract-sign-facts">
              <DataRow first label={t('contracts.signer')} value={active?.name ?? ''} />
              <DataRow label={t('contracts.otpEmail')} value={data?.emailMasked ?? t('contracts.noEmail')} />
            </Group>
            {data?.consentText ? (
              <View style={styles.consent} testID="contract-sign-consent">
                <View style={[styles.box, { backgroundColor: colors.primary }]}>
                  <Icon name="check" size={16} color={colors.onPrimary} />
                </View>
                <Text variant="callout" style={styles.fill}>
                  {data.consentText}
                </Text>
              </View>
            ) : null}
            {failed}
          </ScrollView>
          <View style={styles.sideAction}>{sendButton}</View>
        </View>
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
        {redo}
        {failed}
      </View>
      <ActionBar testID="contract-sign-actions">{sendButton}</ActionBar>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flex: 1, paddingHorizontal: space.lg, paddingTop: space.lg, gap: space.x10, width: '100%', maxWidth: readableWidth, alignSelf: 'center' },
  redo: { flexDirection: 'row', justifyContent: 'flex-end' },
  row: { flexDirection: 'row' },
  document: { padding: space.xl, gap: space.md },
  page: { gap: space.x10, padding: space.x20, borderWidth: stroke.thin, borderRadius: radius.sm },
  clause: { gap: space.x10 },
  box: { width: 22, height: 22, marginTop: 2, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  sideBody: { padding: space.x20, gap: space.x10 },
  consent: { flexDirection: 'row', gap: space.x10 },
  sideAction: { flexDirection: 'row', paddingHorizontal: space.x20, paddingBottom: space.x20 },
});
