import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { invalidate, peek } from '../../api/resource';
import { getSession, useSession } from '../../auth/session';
import { readableWidth } from '../../layout/windowClass';
import { radius, space, stroke, type as typography, useTheme } from '../../theme';
import { StateView } from '../../ui/Blocks';
import { notify } from '../../ui/dialog';
import { haptic } from '../../ui/haptic';
import { IconButton } from '../../ui/IconButton';
import { Icon } from '../../ui/icons';
import { Pressable } from '../../ui/Pressable';
import { PushHeader } from '../../ui/PushHeader';
import { Text } from '../../ui/Text';
import { useChatFormat } from '../chat/ui/format';
import { addresses, badAddress, composeStart, send, sendKey, uploadAttachment, type ComposeMode, type ComposeStart, type EmailFile, type Mailboxes, mailboxesPath } from './api';
import { useEmailErrorText } from './parts';
import { draftTarget, dropEmailDraft, readEmailDraft, writeEmailDraft } from './store';

const defaultMaxBytes = 10 * 1024 * 1024;
const saveAfterMs = 800;

type Pending = { key: string; name: string };

export function ComposeScreen({ mode, mailbox, message }: { mode: ComposeMode; mailbox?: number; message?: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { active } = useSession();
  const errorText = useEmailErrorText();
  const { clock } = useChatFormat();
  const [start, setStart] = useState<ComposeStart | null>(null);
  const [startError, setStartError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const [to, setTo] = useState('');
  const [cc, setCc] = useState('');
  const [bcc, setBcc] = useState('');
  const [copies, setCopies] = useState(false);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [files, setFiles] = useState<EmailFile[]>([]);
  const [pending, setPending] = useState<Pending[]>([]);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const keyRef = useRef(sendKey());
  const target = draftTarget(mode, mailbox ?? null, message ?? null);
  const ready = useRef(false);
  const initial = useRef({ to: '', cc: '', subject: '' });
  const saving = useRef<ReturnType<typeof setTimeout> | null>(null);

  const accountId = active?.id;
  useEffect(() => {
    const account = getSession().accounts.find((one) => one.id === accountId);
    if (!account) return;
    let live = true;
    composeStart(account, mode, { mailbox, message })
      .then((answer) => {
        if (!live) return;
        const draft = readEmailDraft(account.id, target);
        const first = { to: draft?.to ?? answer.to.join(', '), cc: draft?.cc ?? answer.cc.join(', '), subject: draft?.subject ?? answer.subject };
        initial.current = first;
        setStart(answer);
        setTo(first.to);
        setCc(first.cc);
        setCopies(Boolean(first.cc));
        setSubject(first.subject);
        setBody(draft?.body ?? '');
        setFiles(answer.attachments);
        setSavedAt(draft?.savedAt ?? null);
        ready.current = true;
      })
      .catch((error: unknown) => live && setStartError(error));
    return () => {
      live = false;
    };
  }, [accountId, mode, mailbox, message, target, attempt]);

  useEffect(() => {
    keyRef.current = sendKey();
  }, [to, cc, bcc, subject, body, files]);

  useEffect(() => {
    if (!accountId || !ready.current) return undefined;
    const timer = setTimeout(() => {
      saving.current = null;
      if (!ready.current) return;
      const changed = body.trim() || to !== initial.current.to || cc !== initial.current.cc || subject !== initial.current.subject;
      if (!changed) {
        dropEmailDraft(accountId, target);
        setSavedAt(null);
        return;
      }
      const at = Date.now();
      writeEmailDraft(accountId, target, { to, cc, subject, body, savedAt: at });
      setSavedAt(at);
    }, saveAfterMs);
    saving.current = timer;
    return () => {
      clearTimeout(timer);
      if (saving.current === timer) saving.current = null;
    };
  }, [accountId, target, to, cc, subject, body]);

  const maxBytes = (active ? peek<Mailboxes>(active, mailboxesPath)?.max_attachment_bytes : undefined) || defaultMaxBytes;

  const attach = async () => {
    if (!active) return;
    const picked = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true });
    if (picked.canceled) return;
    setFailure(null);
    for (const asset of picked.assets) {
      const local = new File(asset.uri);
      const bytes = asset.size ?? local.size ?? 0;
      if (bytes > maxBytes) {
        if (local.exists) local.delete();
        setFailure(t('email.errors.attachment_too_large_named', { name: asset.name, size: Math.round(maxBytes / 1024 / 1024) }));
        continue;
      }
      const key = `${asset.uri}-${Date.now()}`;
      setPending((current) => [...current, { key, name: asset.name }]);
      try {
        const uploaded = await uploadAttachment(active, asset.uri, asset.mimeType ?? 'application/octet-stream');
        setFiles((current) => [...current, uploaded]);
      } catch (error) {
        setFailure(errorText(error));
      } finally {
        setPending((current) => current.filter((one) => one.key !== key));
        if (local.exists) local.delete();
      }
    }
  };

  const submit = async () => {
    if (!active || !start || sending || pending.length) return;
    const lists = { to: addresses(to), cc: addresses(cc), bcc: addresses(bcc) };
    if (!lists.to.length && !lists.cc.length && !lists.bcc.length) {
      haptic.error();
      setFailure(t('email.errors.recipient_missing'));
      return;
    }
    const wrong = badAddress([...lists.to, ...lists.cc, ...lists.bcc]);
    if (wrong) {
      haptic.error();
      setFailure(t('email.compose.badAddress', { address: wrong }));
      return;
    }
    setSending(true);
    setFailure(null);
    if (saving.current) clearTimeout(saving.current);
    saving.current = null;
    try {
      await send(active, {
        key: keyRef.current,
        mode,
        message_id: start.message_id,
        mailbox_id: start.mailbox_id,
        ...lists,
        subject: subject.trim(),
        body,
        attachment_ids: files.map((file) => file.id),
      });
      dropEmailDraft(active.id, target);
      ready.current = false;
      invalidate(`${active.id}:email.`);
      haptic.send();
      notify(t('email.compose.sent'));
      if (router.canGoBack()) router.back();
      else router.replace('/email');
    } catch (error) {
      haptic.error();
      setFailure(errorText(error));
      setSending(false);
    }
  };

  const title = t(`email.compose.title.${mode}`);
  const box = active ? peek<Mailboxes>(active, mailboxesPath)?.mailboxes.find((one) => one.id === start?.mailbox_id) : undefined;

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="email-compose">
      <PushHeader
        title={title}
        subtitle={box?.email}
        fallback="/email"
        actions={
          start ? (
            <>
              <IconButton icon="attach" label={t('email.compose.attach')} onPress={() => void attach()} disabled={sending} testID="email-attach" />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('email.compose.send')}
                accessibilityState={{ disabled: sending || pending.length > 0, busy: sending }}
                disabled={sending || pending.length > 0}
                onPress={() => void submit()}
                style={({ pressed }) => [styles.send, pressed && { backgroundColor: colors.surface2 }, (sending || pending.length > 0) && styles.dim]}
                testID="email-send">
                {sending ? <ActivityIndicator color={colors.primary} /> : <Icon name="send" variant="fill" color={colors.primary} />}
              </Pressable>
            </>
          ) : null
        }
      />
      {!start ? (
        <StateView loading={!startError} error={startError} onRetry={() => {
            setStartError(null);
            setAttempt((count) => count + 1);
          }} testID="email-compose" />
      ) : (
        <KeyboardAvoidingView style={styles.fill} behavior="padding" automaticOffset>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Line label={t('email.compose.to')} value={to} onChange={setTo} testID="email-to" email>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={copies ? t('email.compose.hideCopies') : t('email.compose.showCopies')}
                accessibilityState={{ expanded: copies }}
                onPress={() => setCopies((now) => !now)}
                style={styles.chevron}
                testID="email-copies">
                <Icon name={copies ? 'chevronUp' : 'chevronDown'} size={20} color={colors.inkSoft} />
              </Pressable>
            </Line>
            {copies ? (
              <>
                <Line label={t('email.compose.cc')} value={cc} onChange={setCc} testID="email-cc" email />
                <Line label={t('email.compose.bcc')} value={bcc} onChange={setBcc} testID="email-bcc" email />
              </>
            ) : null}
            <Line label={t('email.compose.subject')} value={subject} onChange={setSubject} testID="email-subject" />
            <View style={[styles.bodyBox, { backgroundColor: colors.surface }]}>
              <TextInput
                value={body}
                onChangeText={setBody}
                multiline
                textAlignVertical="top"
                accessibilityLabel={t('email.compose.body')}
                placeholder={t('email.compose.body')}
                placeholderTextColor={colors.inkFaint}
                selectionColor={colors.focus}
                style={[typography.body, styles.bodyInput, { color: colors.ink }]}
                testID="email-body"
              />
            </View>
            {files.length || pending.length ? (
              <View style={styles.files}>
                {files.map((file) => (
                  <FileLine key={file.id} name={file.name} bytes={file.size} onRemove={() => setFiles((current) => current.filter((one) => one.id !== file.id))} testID={`email-attached-${file.id}`} />
                ))}
                {pending.map((one) => (
                  <FileLine key={one.key} name={one.name} testID="email-uploading" />
                ))}
              </View>
            ) : null}
            {failure ? (
              <Text variant="footnote" tone="dangerInk" style={styles.inset} accessibilityRole="alert" accessibilityLiveRegion="polite" testID="email-compose-error">
                {failure}
              </Text>
            ) : null}
            {savedAt ? (
              <View style={styles.inset}>
                <View style={[styles.note, { backgroundColor: colors.neutralBand }]} testID="email-draft-note">
                  <Icon name="info" size={20} color={colors.neutralInk} />
                  <Text variant="footnote" tone="neutralInk" style={styles.fill}>
                    {t('email.compose.savedDraft', { time: clock(savedAt) })}
                  </Text>
                </View>
              </View>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

function Line({ label, value, onChange, email, testID, children }: { label: string; value: string; onChange: (next: string) => void; email?: boolean; testID: string; children?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.line, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      <Text variant="callout" tone="inkSoft" importantForAccessibility="no">
        {label}
      </Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        accessibilityLabel={label}
        autoCapitalize={email ? 'none' : 'sentences'}
        autoCorrect={!email}
        keyboardType={email ? 'email-address' : 'default'}
        selectionColor={colors.focus}
        style={[typography.bodyStrong, styles.lineInput, { color: colors.ink }]}
        testID={testID}
      />
      {children}
    </View>
  );
}

function FileLine({ name, bytes, onRemove, testID }: { name: string; bytes?: number; onRemove?: () => void; testID: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { size } = useChatFormat();
  return (
    <View style={[styles.file, { backgroundColor: colors.surface, borderColor: colors.line }]} testID={testID}>
      <Icon name="attach" size={20} color={colors.inkSoft} />
      <View style={styles.fill}>
        <Text variant="button" numberOfLines={1}>
          {name}
        </Text>
        <Text variant="footnote" tone="inkSoft">
          {bytes === undefined ? t('email.compose.uploading') : size(bytes)}
        </Text>
      </View>
      {onRemove ? (
        <IconButton icon="close" label={t('email.compose.remove', { name })} onPress={onRemove} testID={`${testID}-remove`} />
      ) : (
        <View style={styles.chevron}>
          <ActivityIndicator color={colors.inkSoft} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  dim: { opacity: 0.4 },
  content: { paddingBottom: space.xl, width: '100%', maxWidth: readableWidth, alignSelf: 'center' },
  send: { width: 48, height: 48, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.x10, minHeight: 52, paddingLeft: space.lg, paddingRight: space.sm, borderBottomWidth: stroke.thin },
  lineInput: { flex: 1, minHeight: 48, paddingVertical: 0 },
  chevron: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  bodyBox: { paddingVertical: space.x14, paddingHorizontal: space.lg },
  bodyInput: { minHeight: 154, padding: 0 },
  files: { gap: space.sm, paddingHorizontal: space.lg, paddingTop: space.md },
  file: { flexDirection: 'row', alignItems: 'center', gap: space.x10, paddingLeft: space.md, paddingRight: 2, minHeight: 56, borderRadius: radius.card, borderWidth: stroke.thin },
  inset: { paddingHorizontal: space.lg, paddingTop: space.md },
  note: { flexDirection: 'row', gap: space.x10, paddingVertical: space.x10, paddingHorizontal: space.md, borderRadius: radius.card },
});
