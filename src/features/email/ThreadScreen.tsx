import * as Sharing from 'expo-sharing';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { invalidate, useResource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { useCan } from '../../auth/useAccess';
import { readableWidth } from '../../layout/windowClass';
import { radius, space, stroke, useTheme } from '../../theme';
import { StateView } from '../../ui/Blocks';
import { Button } from '../../ui/Button';
import { notify } from '../../ui/dialog';
import { Icon, type IconName } from '../../ui/icons';
import { useBottomInset } from '../../ui/insets';
import { Pressable } from '../../ui/Pressable';
import { PushHeader } from '../../ui/PushHeader';
import { Text } from '../../ui/Text';
import { ScheduleSheet } from '../activity/ScheduleSheet';
import { plainText } from '../chat/html';
import { downloadForOpening } from '../chat/files';
import { Avatar } from '../chat/ui/Avatar';
import { useChatFormat } from '../chat/ui/format';
import { parseServerDate } from '../discovery/dates';
import { attachmentHeaders, attachmentPath, mailboxes as readMailboxes, mailboxesPath, readThread, type EmailFile, type EmailMessage, type EmailThread, type Mailboxes } from './api';
import { ActionBar } from './parts';

type FileLook = { icon: IconName; fill: 'dangerBand' | 'okBand' | 'neutralBand' | 'select'; ink: 'dangerInk' | 'okInk' | 'neutralInk' | 'selectInk' };

function lookOf(file: EmailFile): FileLook {
  if (file.mimetype === 'application/pdf') return { icon: 'pdf', fill: 'dangerBand', ink: 'dangerInk' };
  if (file.mimetype.startsWith('image/')) return { icon: 'image', fill: 'select', ink: 'selectInk' };
  if (/sheet|excel|csv/.test(file.mimetype)) return { icon: 'table', fill: 'okBand', ink: 'okInk' };
  return { icon: 'file', fill: 'neutralBand', ink: 'neutralInk' };
}

export function bodyOf(message: EmailMessage): string {
  return (message.body_text || plainText(message.body_html || '')).trim();
}

function seedOf(text: string): number {
  let seed = 0;
  for (const char of text) seed = (seed * 31 + char.charCodeAt(0)) % 100_000;
  return seed;
}

export function ThreadScreen({ id, inline = false }: { id: number; inline?: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { active } = useSession();
  const team = useCan('team');
  const shown = useResource<EmailThread>(`email.thread.${id}`, (account) => readThread(account, id), 15_000);
  const boxes = useResource<Mailboxes>(mailboxesPath, readMailboxes, 60_000, true);
  const [todo, setTodo] = useState(false);
  const bottom = useBottomInset(space.xl);
  const data = shown.data;
  const own = boxes.data?.mailboxes.find((one) => one.id === data?.mailbox_id)?.email ?? '';
  const messages = data?.messages ?? [];
  const latest = messages[messages.length - 1];

  const seen = useRef(false);
  useEffect(() => {
    if (!data || !active || seen.current) return;
    seen.current = true;
    invalidate(`${active.id}:${mailboxesPath}`);
    invalidate(`${active.id}:email.threads.`);
  }, [data, active]);

  const compose = (mode: 'reply' | 'forward') => {
    if (!latest) return;
    router.push({ pathname: '/email/compose', params: { mode, message: String(latest.id) } });
  };

  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="email-thread">
      <PushHeader title={t('email.title')} back={!inline} fallback="/email" />
      {!data ? (
        <StateView loading={!shown.error} error={shown.error} onRetry={() => void shown.refresh()} testID="email-thread" />
      ) : (
        <>
          <ScrollView contentContainerStyle={[styles.content, !(data.may_reply && latest) && { paddingBottom: bottom }]} testID="email-thread-body">
            <Text variant="hero" accessibilityRole="header" selectable>
              {data.thread.subject || t('email.noSubject')}
            </Text>
            {messages.map((message, index) => (
              <Message key={message.id} message={message} own={own} open={index === messages.length - 1} first={index === 0} />
            ))}
            {team && latest ? (
              <View style={styles.work}>
                <Button
                  kind="secondary"
                  height={44}
                  icon="addCircle"
                  label={t('email.read.makeTask')}
                  onPress={() => setTodo(true)}
                  style={styles.fill}
                  testID="email-make-task"
                />
              </View>
            ) : null}
          </ScrollView>
          {data.may_reply && latest ? (
            <ActionBar testID="email-thread-actions">
              <Button icon="reply" label={t('email.read.reply')} onPress={() => compose('reply')} style={styles.fill} testID="email-reply" />
              <Button kind="outline" icon="forwardMessage" label={t('email.read.forward')} onPress={() => compose('forward')} style={styles.fill} testID="email-forward" />
            </ActionBar>
          ) : null}
        </>
      )}
      {todo && data && latest ? (
        <ScheduleSheet
          mode={{
            kind: 'todo',
            summary: data.thread.subject,
            note: t('email.read.taskNote', { from: latest.from_name || latest.from_email, email: latest.from_email }),
          }}
          onClose={() => setTodo(false)}
          onSaved={() => {
            setTodo(false);
            notify(t('email.read.taskMade'));
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

function Message({ message, own, open: startOpen, first }: { message: EmailMessage; own: string; open: boolean; first: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { listTime } = useChatFormat();
  const [open, setOpen] = useState(startOpen);
  const at = parseServerDate(message.date);
  const when = at ? listTime(at.getTime()) : '';
  const name = message.from_name || message.from_email;
  const toMe = own && message.to.some((one) => one.toLowerCase() === own.toLowerCase());
  const recipients = toMe ? t('email.read.toMe') : message.to[0] ? t('email.read.toOther', { email: message.to[0] }) : '';
  const body = bodyOf(message);
  const head = (
    <View style={styles.sender}>
      <Avatar name={name} seed={seedOf(message.from_email)} size={40} />
      <View style={styles.fill}>
        <Text variant="row" numberOfLines={1}>
          {name}
        </Text>
        <Text variant="footnote" tone="inkSoft" numberOfLines={open ? 2 : 1}>
          {open ? [message.from_email, recipients].filter(Boolean).join(' · ') : body}
        </Text>
      </View>
      <Text variant="footnote" tone="inkFaint">
        {when}
      </Text>
    </View>
  );
  return (
    <View style={[styles.message, !first && { borderTopWidth: stroke.thin, borderColor: colors.line, paddingTop: space.md }]} testID={`email-message-${message.id}`}>
      {open ? (
        head
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={[name, when, body].filter(Boolean).join(', ')}
          accessibilityHint={t('email.read.expand')}
          onPress={() => setOpen(true)}
          style={styles.minTouch}
          testID={`email-message-open-${message.id}`}>
          {head}
        </Pressable>
      )}
      {open ? (
        <>
          <Text variant="body" selectable testID={`email-message-body-${message.id}`}>
            {body || t('email.read.noBody')}
          </Text>
          {message.attachments.map((file) => (
            <Attachment key={file.id} file={file} />
          ))}
        </>
      ) : null}
    </View>
  );
}

function Attachment({ file }: { file: EmailFile }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { active } = useSession();
  const { size } = useChatFormat();
  const [busy, setBusy] = useState(false);
  const look = lookOf(file);
  const save = async () => {
    if (!active || busy) return;
    setBusy(true);
    try {
      const saved = await downloadForOpening(
        { accountId: active.id, attachmentId: file.id, checksum: `email-${file.size}` },
        `${active.origin}${attachmentPath(file.id)}`,
        file.name,
        await attachmentHeaders(active),
      );
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(saved.uri, { mimeType: file.mimetype, dialogTitle: file.name });
      else notify(t('email.read.shareUnavailable'));
    } catch {
      notify(t('email.read.downloadFailed'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={[styles.file, { backgroundColor: colors.surface, borderColor: colors.line }]} testID={`email-file-${file.id}`}>
      <View style={[styles.tile, { backgroundColor: colors[look.fill] }]}>
        <Icon name={look.icon} size={22} color={colors[look.ink]} />
      </View>
      <View style={styles.fill}>
        <Text variant="button" numberOfLines={1}>
          {file.name}
        </Text>
        <Text variant="footnote" tone="inkSoft">
          {size(file.size)}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('email.read.download', { name: file.name })}
        accessibilityState={{ busy }}
        disabled={busy}
        onPress={() => void save()}
        style={styles.download}
        testID={`email-file-save-${file.id}`}>
        <Icon name="download" size={20} color={colors.inkSoft} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: space.lg, paddingBottom: space.xl, gap: space.md, width: '100%', maxWidth: readableWidth, alignSelf: 'center' },
  message: { gap: space.md },
  sender: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  minTouch: { minHeight: 48, justifyContent: 'center' },
  file: { flexDirection: 'row', alignItems: 'center', gap: space.x10, paddingVertical: space.sm, paddingLeft: space.x10, paddingRight: 2, borderRadius: radius.card, borderWidth: stroke.thin },
  tile: { width: 40, height: 40, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' },
  download: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  work: { flexDirection: 'row', gap: space.sm },
});
