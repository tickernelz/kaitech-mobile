import { randomUUID } from 'expo-crypto';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { ActivityIndicator, AppState, FlatList, Keyboard, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Pressable } from '../../ui/Pressable';
import { update, useResource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { readableWidth, useWindowClass } from '../../layout/windowClass';
import { radius, space, stroke, useTheme } from '../../theme';
import { Text } from '../../ui/Text';
import { localFile, dropFile } from '../chat/files';
import { useUploadLimit } from '../chat/limits';
import { coworkerFallbackBytes, withinBudget } from '../chat/uploadRule';
import { pickAttachments, type AttachSource, type Picked } from '../chat/ui/attach';
import { useChatFormat } from '../chat/ui/format';
import { Icon } from '../../ui/icons';
import { MicButton, RecordingStrip, StagedFile, UploadProgress } from '../chat/ui/MediaControls';
import { AttachSheet } from '../chat/ui/composer/AttachSheet';
import { SendButton, useSolidCapsule } from '../chat/ui/composer/Controls';
import { ComposerCapsule, ComposerSurface, RoundButton, composerStyles } from '../chat/ui/composer/Shell';
import { Attachments } from '../chat/ui/MessageBubble';
import { GalleryContext } from '../chat/ui/media/gallery';
import { galleryItems } from '../chat/media/viewer';
import { useVoiceHold, type Voice } from '../chat/ui/useVoiceHold';
import { ask, cards as readCards, panel, transcript, type Card, type Cursor, type Document, type TranscriptItem } from './api';
import { DecisionCard } from './DecisionCard';
import { parseServerDate } from './dates';
import { KaiBotAvatar, KaiBotMascot } from '../../ui/KaiBotAvatar';
import { chatAttachments } from './files';
import { ItemsContext, ThreadContext, type Thread } from './kt/place';
import { Markdown } from './Markdown';
import { sourceBlocks } from '../chat/markdown';
import { FormatBar, useMarkup } from '../chat/ui/FormatBar';
import { RichText } from '../chat/ui/RichText';
import { flushDrafts, openConversation, readDraft, useOpenConversation, writeDraft } from './store';
import { viewConversation } from './viewing';
import { entriesOf, mergeItems, stepCount, stepLine, type Entry } from './thread';
import { StateView, useErrorText } from '../../ui/Blocks';
import { notify } from '../../ui/dialog';
import { hideWhen } from '../../ui/cover';

const bottomSlack = 48;
const pollMs = 2500;

type Staged = Picked | Voice;
type Pending = { key: string; text: string; failed: unknown; turnId?: number; files: Staged[]; sent: number | null };

function documentsOf(files: Staged[]): Promise<Document[]> {
  return Promise.all(files.map(async (file) => ({ name: file.name, mimetype: file.mimetype, data: await localFile(file.uri).base64() })));
}

function PendingFile({ file, sent }: { file: Staged; sent: number | null }) {
  const { t } = useTranslation('chat');
  const { colors } = useTheme();
  const { duration } = useChatFormat();
  const name = file.voice ? t('composer.voiceLength', { length: duration(file.durationMs) }) : file.name;
  return (
    <View style={[styles.pendingFile, { backgroundColor: colors.surface }]}>
      <Icon name={file.voice ? 'mic' : file.mimetype.startsWith('image/') ? 'image' : 'file'} color={colors.inkSoft} />
      <View style={styles.fill}>
        {sent === null ? (
          <Text variant="callout" numberOfLines={1}>
            {name}
          </Text>
        ) : (
          <UploadProgress name={name} sent={sent} testID="coworker-upload-progress" />
        )}
      </View>
    </View>
  );
}

function JobCard({ item, origin, testID }: { item: TranscriptItem; origin: string; testID: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const state = item.state === 'done' || item.state === 'failed' ? item.state : 'running';
  return (
    <View style={[styles.job, { borderColor: state === 'failed' ? colors.dangerInk : colors.line, backgroundColor: colors.surface }]} testID={`${testID}-job-${state}`}>
      <View style={styles.row} accessibilityLiveRegion="polite">
        {state === 'running' ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <Icon name={state === 'done' ? 'check' : 'alert'} color={state === 'done' ? colors.primary : colors.dangerInk} />
        )}
        <Text variant="headline" tone={state === 'failed' ? 'dangerInk' : undefined} style={styles.fill}>
          {t(`discovery.thread.job.${state}`)}
        </Text>
      </View>
      {item.body ? <Markdown text={item.body} turnId={item.turnId} seq={item.seq} reads={item.blockReads ?? null} /> : null}
      <Attachments attachments={chatAttachments(item.attachments)} origin={origin} mine={false} />
    </View>
  );
}

function useTranscript(conversation: number | null) {
  const { active } = useSession();
  const [items, setItems] = useState<TranscriptItem[]>([]);
  const [following, setFollowing] = useState(false);
  const [pendingQuestion, setPendingQuestion] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);
  const cursor = useRef<Cursor | undefined>(undefined);
  const busy = useRef(false);
  const focused = useRef(true);

  const pull = useCallback(async () => {
    if (!active || !conversation || busy.current) return;
    busy.current = true;
    setLoading(!cursor.current);
    try {
      const next = await transcript(active, conversation, cursor.current);
      cursor.current = next.cursor;
      setItems((current) => mergeItems(current, next.items));
      setFollowing(next.following);
      setPendingQuestion(next.pending_question);
      setError(null);
    } catch (failure) {
      setError(failure);
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, [active, conversation]);

  useEffect(() => {
    void pull();
  }, [pull]);

  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      return () => {
        focused.current = false;
      };
    }, []),
  );

  useEffect(() => {
    if (!following) return;
    const timer = setInterval(() => {
      if (focused.current && AppState.currentState === 'active') void pull();
    }, pollMs);
    return () => clearInterval(timer);
  }, [following, pull]);

  return { items, following, pendingQuestion, error, loading, pull, setFollowing };
}

function Bubble({ mine, children, testID }: { mine: boolean; children: React.ReactNode; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View
      testID={testID}
      style={[
        styles.bubble,
        mine
          ? [styles.mine, { backgroundColor: colors.select }]
          : [styles.theirs, { backgroundColor: colors.surface, borderColor: colors.line }],
      ]}>
      {children}
    </View>
  );
}

function Steps({ entry }: { entry: Extract<Entry, { kind: 'steps' }> }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const count = t('discovery.thread.steps', { count: stepCount(entry.steps) });
  const said = stepLine(entry.steps);
  return (
    <View style={styles.stepsWrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((value) => !value)}
        hitSlop={{ top: 11, bottom: 11 }}
        style={[styles.steps, { borderColor: colors.line }]}
        testID="coworker-steps">
        <Icon name="steps" size={16} color={colors.inkFaint} />
        <Text variant="footnote" tone="inkFaint" style={styles.shrink} numberOfLines={1}>
          {said ? `${said} · ${count}` : count}
        </Text>
        <Icon name={open ? 'chevronDown' : 'forward'} size={14} color={colors.inkFaint} />
      </Pressable>
      {open
        ? entry.steps
            .filter((step) => step.kind === 'tool_call')
            .map((step) => (
              <Text key={`${step.turnId}:${step.seq}`} variant="footnote" tone="inkSoft">
                {step.intention?.trim() || step.name}
              </Text>
            ))
        : null}
    </View>
  );
}

function Speaker({ at }: { at: string }) {
  const { t } = useTranslation();
  const { clock } = useChatFormat();
  const when = parseServerDate(at)?.getTime();
  return (
    <View style={styles.speaker} testID="coworker-speaker">
      <KaiBotAvatar size={22} />
      <Text variant="footnote" tone="inkSoft">
        {when === undefined ? t('discovery.thread.title') : t('discovery.thread.who', { time: clock(when) })}
      </Text>
    </View>
  );
}

function turnOf(entry: Entry): number {
  return entry.kind === 'steps' ? entry.steps[0].turnId : entry.item.turnId;
}

function atOf(entry: Entry): string {
  return entry.kind === 'steps' ? entry.steps[0].occurredAt : entry.item.occurredAt;
}

export function CoworkerThread({
  programme,
  focusCard,
  focusInput = 0,
  prefill = '',
  testID = 'coworker',
}: {
  programme: number;
  focusCard?: number;
  focusInput?: number;
  prefill?: string;
  testID?: string;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { active } = useSession();
  const errorText = useErrorText();
  const account = active?.id ?? '';
  const conversation = useOpenConversation(account, programme);
  const [draft, setDraftText] = useState(() => readDraft(account, programme, conversation) || (conversation ? '' : prefill));
  const setDraft = (text: string) => {
    setDraftText(text);
    writeDraft(account, programme, conversation, text);
  };
  const [pending, setPending] = useState<Pending[]>([]);
  const [files, setFiles] = useState<Staged[]>([]);
  const [sheet, setSheet] = useState(false);
  const attachButton = useRef<ComponentRef<typeof View>>(null);
  const maxBytes = useUploadLimit(active, 'coworker') ?? coworkerFallbackBytes;
  const { t: chatT } = useTranslation('chat');
  const { size } = useChatFormat();
  const held = useRef<{ files: Staged[]; pending: Pending[] }>({ files: [], pending: [] });
  const sending = useRef(new Set<string>());
  const mounted = useRef(true);
  useEffect(() => {
    held.current = { files, pending };
  }, [files, pending]);
  useEffect(() => {
    mounted.current = true;
    const inFlight = sending.current;
    return () => {
      mounted.current = false;
      const { files: staged, pending: unsent } = held.current;
      const abandoned = unsent.filter((entry) => entry.turnId === undefined && !inFlight.has(entry.key));
      [...staged, ...abandoned.flatMap((entry) => entry.files)].forEach((file) => dropFile(file.uri));
    };
  }, []);
  useFocusEffect(useCallback(() => (conversation ? viewConversation(conversation) : undefined), [conversation]));
  const thread = useTranscript(conversation);
  const programmePanel = useResource(`discovery.panel.${programme}`, (signedIn) => panel(signedIn, programme));
  const list = useRef<FlatList<Entry | Pending | Card>>(null);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const markup = useMarkup(draft, setDraft, input);
  const { windowClass, width } = useWindowClass();

  useEffect(() => {
    if (focusInput) input.current?.focus();
  }, [focusInput]);

  useEffect(() => flushDrafts, []);

  const cardIds = useMemo(() => {
    const ids = (programmePanel.data?.packets ?? [])
      .filter((packet) => conversation && packet.conversation_id === conversation)
      .map((packet) => packet.id);
    return focusCard && !ids.includes(focusCard) ? [...ids, focusCard] : ids;
  }, [programmePanel.data, conversation, focusCard]);
  const cardKey = `discovery.threadCards.${programme}.${cardIds.join(',')}`;
  const threadCards = useResource(cardIds.length ? cardKey : null, (signedIn) => readCards(signedIn, cardIds), 10_000);

  const asked = useMemo(() => new Set(thread.items.filter((item) => item.kind === 'request').map((item) => item.turnId)), [thread.items]);
  const shownPending = pending.filter((entry) => entry.turnId === undefined || !asked.has(entry.turnId));

  const send = async (entry: Pending) => {
    if (!active || sending.current.has(entry.key)) return;
    sending.current.add(entry.key);
    setPending((current) => [...current.filter((other) => other.key !== entry.key), { ...entry, failed: null, sent: null }]);
    try {
      const documents = await documentsOf(entry.files);
      const answer = await ask(
        active,
        { key: entry.key, request: entry.text, conversationId: conversation ?? undefined, programme, documents },
        documents.length ? (fraction) => progressOf(entry.key, fraction) : undefined,
      );
      entry.files.forEach((file) => dropFile(file.uri));
      setPending((current) => current.map((other) => (other.key === entry.key ? { ...other, turnId: answer.turn_id, sent: null } : other)));
      if (answer.conversation_id !== conversation) openConversation(account, programme, answer.conversation_id);
      thread.setFollowing(true);
      void thread.pull();
      void programmePanel.refresh();
    } catch (failure) {
      if (!mounted.current) entry.files.forEach((file) => dropFile(file.uri));
      setPending((current) => current.map((other) => (other.key === entry.key ? { ...other, failed: failure, sent: null } : other)));
    } finally {
      sending.current.delete(entry.key);
    }
  };

  const progressOf = (key: string, fraction: number) => {
    const next = Math.round(fraction * 100) / 100;
    setPending((current) => (current.some((other) => other.key === key && other.sent !== next) ? current.map((other) => (other.key === key ? { ...other, sent: next } : other)) : current));
  };

  const voice = useVoiceHold((recorded) => void send({ key: randomUUID(), text: '', failed: null, files: [recorded], sent: null }));

  const pickFrom = async (source: AttachSource) => {
    setSheet(false);
    const staged = await pickAttachments(source, chatT, maxBytes, size);
    const { kept, refused } = withinBudget(held.current.files, staged, maxBytes);
    refused.forEach((file) => dropFile(file.uri));
    if (refused.length) notify(chatT('composer.tooMuch', { count: refused.length, names: refused.map((file) => file.name).join(', '), limit: size(maxBytes) }));
    if (kept.length) setFiles((current) => [...current, ...kept]);
  };

  const reply = (text: string) => void send({ key: randomUUID(), text, failed: null, files: [], sent: null });
  const replyRef = useRef(reply);
  useEffect(() => {
    replyRef.current = reply;
  });
  const onReply = useCallback((text: string) => replyRef.current(text), []);
  const threadContext = useMemo<Thread>(() => ({ account: active, origin: active?.origin ?? '', onReply }), [active, onReply]);
  const shownCount = useRef(0);
  const atBottom = useRef(true);
  const submit = () => {
    const text = draft.trim();
    if ((!text && !files.length) || !active) return;
    const outgoing = files;
    setDraft('');
    setFiles([]);
    input.current?.clear();
    if (windowClass === 'compact') Keyboard.dismiss();
    void send({ key: randomUUID(), text, failed: null, files: outgoing, sent: null });
  };

  const entries = useMemo(() => entriesOf(thread.items), [thread.items]);
  const speaks = useMemo(() => {
    const first = new Set<string>();
    entries.forEach((entry, index) => {
      if (entry.kind === 'request' || entry.kind === 'job') return;
      const before = entries[index - 1];
      if (!before || before.kind === 'request' || before.kind === 'job' || turnOf(before) !== turnOf(entry)) first.add(entry.id);
    });
    return first;
  }, [entries]);
  const shownItems = useRef(thread.items);
  shownItems.current = thread.items;
  const gallery = useCallback(() => galleryItems(shownItems.current.flatMap((item) => chatAttachments(item.attachments))), []);
  const data: (Entry | Pending | Card)[] = [...entries, ...shownPending, ...(threadCards.data ?? [])];

  const onAnswered = (next: Card) => {
    if (threadCards.key) update<Card[]>(threadCards.key, (current) => (current ?? []).map((card) => (card.id === next.id ? next : card)));
    void programmePanel.refresh();
    void thread.pull();
  };

  const render = ({ item }: { item: Entry | Pending | Card }) => {
    if ('title' in item) return <DecisionCard card={item} onAnswered={onAnswered} />;
    if ('key' in item || !speaks.has(item.id)) return said(item);
    return (
      <View style={styles.turn}>
        <Speaker at={atOf(item)} />
        {said(item)}
      </View>
    );
  };

  const said = (item: Entry | Pending) => {
    if ('key' in item) {
      return (
        <View style={styles.pendingWrap}>
          <Bubble mine testID={`${testID}-pending`}>
            {item.files.map((file) => (
              <PendingFile key={file.uri} file={file} sent={item.failed ? null : item.sent} />
            ))}
            {item.text ? <RichText blocks={sourceBlocks(item.text, false)} tint={colors.surface} /> : null}
          </Bubble>
          {item.failed ? (
            <Pressable accessibilityRole="button" onPress={() => void send(item)} style={styles.retry} testID={`${testID}-retry`}>
              <Text variant="footnote" tone="dangerInk">
                {errorText(item.failed)} {t('discovery.retry')}
              </Text>
            </Pressable>
          ) : (
            <Text variant="footnote" tone="inkFaint" style={styles.status}>
              {t('discovery.thread.sending')}
            </Text>
          )}
        </View>
      );
    }
    if (item.kind === 'request') {
      return (
        <Bubble mine testID={`${testID}-request`}>
          <Attachments attachments={chatAttachments(item.item.attachments)} origin={active?.origin ?? ''} mine />
          {item.item.body ? <RichText blocks={sourceBlocks(item.item.body, false)} tint={colors.surface} selectable /> : null}
        </Bubble>
      );
    }
    if (item.kind === 'reply') {
      return (
        <Bubble mine={false} testID={`${testID}-reply`}>
          {item.item.body.trim() ? <Markdown text={item.item.body} turnId={item.item.turnId} seq={item.item.seq} reads={item.item.blockReads ?? null} /> : null}
          <Attachments attachments={chatAttachments(item.item.attachments)} origin={active?.origin ?? ''} mine={false} />
        </Bubble>
      );
    }
    if (item.kind === 'failure') {
      return (
        <View style={[styles.failure, { backgroundColor: colors.dangerBand }]} testID={`${testID}-failure`}>
          <Text tone="dangerInk">{item.item.failure?.said || t('discovery.thread.failed')}</Text>
          {item.item.failure?.help ? (
            <Text variant="footnote" tone="dangerInk">
              {item.item.failure.help}
            </Text>
          ) : null}
        </View>
      );
    }
    if (item.kind === 'job') return <JobCard item={item.item} origin={active?.origin ?? ''} testID={testID} />;
    return <Steps entry={item} />;
  };

  const canSend = (draft.trim().length > 0 || files.length > 0) && !voice.recording;
  const solid = useSolidCapsule();
  const empty = !conversation && !shownPending.length;
  return (
    <KeyboardAvoidingView key={width} behavior="padding" automaticOffset style={styles.fill} testID={testID}>
      <View style={styles.fill} collapsable={false} importantForAccessibility={hideWhen(sheet)}>
      {empty ? (
        <StateView empty={{ title: t('discovery.thread.emptyTitle'), body: t('discovery.thread.emptyBody'), art: <KaiBotMascot /> }} testID={testID} />
      ) : thread.loading && !thread.items.length ? (
        <StateView loading testID={testID} />
      ) : thread.error && !thread.items.length ? (
        <StateView error={thread.error} onRetry={() => void thread.pull()} testID={testID} />
      ) : (
        <ThreadContext.Provider value={threadContext}>
        <ItemsContext.Provider value={thread.items}>
        <GalleryContext.Provider value={gallery}>
        <FlatList
          ref={list}
          data={data}
          keyExtractor={(item) => ('title' in item ? `card-${item.id}` : 'key' in item ? item.key : item.id)}
          renderItem={render}
          contentContainerStyle={styles.list}
          onScroll={(event) => {
            const { contentOffset, layoutMeasurement, contentSize } = event.nativeEvent;
            atBottom.current = contentOffset.y + layoutMeasurement.height >= contentSize.height - bottomSlack;
          }}
          scrollEventThrottle={100}
          onContentSizeChange={() => {
            if (shownCount.current === data.length && !atBottom.current) return;
            shownCount.current = data.length;
            list.current?.scrollToEnd({ animated: false });
          }}
          keyboardShouldPersistTaps="handled"
          ListFooterComponent={
            thread.following ? (
              <Text variant="footnote" tone="inkSoft" style={styles.working} accessibilityLiveRegion="polite" testID={`${testID}-working`}>
                {thread.pendingQuestion ? t('discovery.thread.waitingForYou') : t('discovery.thread.working')}
              </Text>
            ) : undefined
          }
        />
        </GalleryContext.Provider>
        </ItemsContext.Provider>
        </ThreadContext.Provider>
      )}
      </View>
      {files.length ? (
        <ScrollView
          horizontal
          contentContainerStyle={styles.staged}
          style={{ backgroundColor: colors.canvas }}
          showsHorizontalScrollIndicator={false}
          importantForAccessibility={hideWhen(sheet)}
          testID={`${testID}-staged`}>
          {files.map((file, index) => (
            <StagedFile
              key={file.uri}
              name={file.name}
              mimetype={file.mimetype}
              onRemove={() => {
                dropFile(file.uri);
                setFiles((current) => current.filter((_, position) => position !== index));
              }}
            />
          ))}
        </ScrollView>
      ) : null}
      <ComposerSurface testID={`${testID}-composer`}>
        <View style={composerStyles.row} importantForAccessibility={hideWhen(sheet)}>
        {voice.recording ? (
          <RecordingStrip recording={voice.recording} />
        ) : (
          <>
            <RoundButton ref={attachButton} icon="add" label={t('discovery.thread.attach')} inRow edge onPress={() => setSheet(true)} testID={`${testID}-attach`} />
            <View style={composerStyles.group}>
            <ComposerCapsule solid={solid} end testID={`${testID}-capsule`}>
            <View style={[composerStyles.field, composerStyles.fieldAlone]}>
            <TextInput
              ref={input}
              value={draft}
              onChangeText={setDraft}
              {...markup.inputProps}
              placeholder={t('discovery.thread.placeholder')}
              placeholderTextColor={colors.inkFaint}
              accessibilityLabel={t('discovery.thread.placeholder')}
              multiline
              disableFullscreenUI
              submitBehavior="submit"
              returnKeyType="send"
              onSubmitEditing={submit}
              selectionColor={colors.focus}
              testID={`${testID}-input`}
              style={[composerStyles.input, { color: colors.ink }]}
            />
            </View>
            </ComposerCapsule>
            </View>
          </>
        )}
        <View style={voice.recording ? undefined : composerStyles.endSlot} testID={`${testID}-end`}>
          {canSend ? <SendButton label={t('discovery.thread.send')} onPress={submit} testID={`${testID}-send`} /> : null}
          <MicButton voice={voice} hidden={canSend} testID={`${testID}-mic`} />
        </View>
        </View>
      </ComposerSurface>
      {markup.showBar && !voice.recording ? (
        <View style={[styles.formatBar, { backgroundColor: colors.canvas }]} importantForAccessibility={hideWhen(sheet)}>
          <FormatBar onApply={markup.apply} />
        </View>
      ) : null}
      <AttachSheet visible={sheet} onClose={() => setSheet(false)} onPick={(source) => void pickFrom(source)} returnFocus={attachButton} />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  pendingFile: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm, borderRadius: radius.md, minHeight: 48, minWidth: 220 },
  job: { borderRadius: radius.card, borderWidth: stroke.thin, padding: space.lg, gap: space.sm },
  staged: { gap: space.sm, paddingHorizontal: space.lg, paddingTop: space.sm },
  fill: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  list: { paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.md, gap: space.x10, width: '100%', maxWidth: readableWidth, alignSelf: 'center' },
  bubble: { borderRadius: radius.card },
  mine: { alignSelf: 'flex-end', maxWidth: 280, paddingHorizontal: space.md, paddingVertical: space.sm },
  theirs: { alignSelf: 'stretch', borderWidth: stroke.thin, padding: space.md, gap: space.sm },
  turn: { gap: space.x10 },
  speaker: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  stepsWrap: { gap: space.xs, alignItems: 'flex-start' },
  steps: { flexDirection: 'row', alignItems: 'center', gap: space.x6, borderRadius: radius.pill, borderWidth: stroke.thin, paddingHorizontal: space.sm, paddingVertical: space.x3, maxWidth: '100%' },
  shrink: { flexShrink: 1 },
  failure: { borderRadius: radius.card, padding: space.lg, gap: space.xs },
  pendingWrap: { gap: space.xs },
  status: { alignSelf: 'flex-end' },
  retry: { alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center' },
  working: { textAlign: 'center', paddingVertical: space.sm },
  formatBar: { paddingHorizontal: space.lg, paddingBottom: space.sm },
});
