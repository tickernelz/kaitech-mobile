import { FlashList, type FlashListRef } from '@shopify/flash-list';
import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';
import { ThreadLoading } from './thread/ThreadLoading';
import { useScrollSettle } from './thread/useScrollSettle';
import { Pressable } from '../../../ui/Pressable';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { setThreadOverlap, useCapsulePadding } from '../../../layout/capsuleRoom';
import { readableWidth, useLargeText } from '../../../layout/windowClass';
import { radius, space, stroke, useTheme } from '../../../theme';
import { useReduceMotion } from '../../../theme/reduceMotion';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { duration, easing } from '../../../theme/motion';
import { Text } from '../../../ui/Text';
import { onRealtimeNotifications, chatClient, loadWorks, refreshConversations, conversationById, discardSend, stampSendShown, takeSendStart, fetchNewer, fillThreadFromCache, getChat, loadAround, loadLatest, loadOlder, openSubThread, openThread, primeThread, retrySend, threadOf, useChat } from '../chat';
import { readAnchor, writeAnchor } from '../drafts';
import { plainText } from '../html';
import { bodyPreview, preparseBodies } from '../markdown';
import { attachmentUrl, readersOf, readState } from '../odoo';
import { isPlayed, setVoiceNext } from '../voicePlayer';
import { nextVoiceAfter, voiceIdOf } from '../voice/next';
import { useCookie } from './useCookie';
import { VoiceMiniBar } from './VoiceNote';
import { buildRows, rowType, type Row } from '../rows';
import { lineKnown, newMessageLine, opensAtLine, seenSince, unseenSince } from '../bottom';
import { JumpToLatest } from './thread/JumpToLatest';
import { useFollowBottom } from './thread/useFollowBottom';
import type { Message } from '../types';
import { Composer, type ComposerHandle } from './Composer';
import { useChatFormat } from './format';
import { Icon } from '../../../ui/icons';
import { MessageActions, type MessageAction } from './MessageActions';
import { FoldScrollContext, type FoldScroll } from './foldProbe';
import { holdEnd, setFoldOpen, type EndScroller } from '../fold';
import { messageOptions } from '../messageOptions';
import { taskTarget } from '../slash';
import { hasFeature } from '../features';
import { markUnreadFrom, messageLink, removeMessage, setPinned, toggleStar, toggleTranslation, type Result } from '../messageActions';
import { failureText } from './actions/failure';
import { setStickerFavorite } from '../composerExtras';
import { EmojiPicker } from './EmojiPicker';
import { ActivitySheet } from './actions/ActivitySheet';
import { DocumentSheet } from './actions/DocumentSheet';
import { ForwardSheet } from './actions/ForwardSheet';
import { MeetingSheet } from './actions/MeetingSheet';
import { ReactionsSheet } from './actions/ReactionsSheet';
import { ReadersSheet } from './actions/ReadersSheet';
import { TaskSheet } from './actions/TaskSheet';
import { ThreadActionsSheet } from './thread/ThreadActionsSheet';
import { ThreadHeader } from './thread/ThreadHeader';
import { useAutoTranslate } from './useAutoTranslate';
import { useReaction } from './useReaction';
import { MessageCards, MessageGroup, useAgentCards, useRecordCards } from './coworker/Cards';
import { KaiBotCard, useBotActions } from './KaiBotCard';
import { WorkBar, WorkSheet } from './coworker/Work';
import { linksOfMessage, type RecordCard } from '../coworker';
import { authorFace, MessageBubble, PendingBubble, type Quote } from './MessageBubble';
import { setShownMessages } from './visible';
import { richLabel } from './RichMedia';
import { GalleryContext } from './media/gallery';
import { galleryOfMessages } from '../media/viewer';
import { NotifySheet } from './NotifySheet';
import { router } from 'expo-router';
import { ChatBackground } from '../../appearance/ChatBackground';
import { usePartnerStatus } from '../../people/statuses';
import { confirm } from '../../../ui/dialog';
import { Banner } from '../../../ui/Banner';
import { awayFrom, setCoworker, type Away } from '../chatInfo';
import { touchTarget } from '../../../ui/touch';
import { Behind } from '../../../ui/cover';
import { useCan } from '../../../auth/useAccess';

const noticeMs = 4000;
const revealCapMs = 1500;
const loadingAfterMs = 700;
const steadyMs = 140;
const olderStep = 20;
let lastOverlap = 0;
const drawDistance = 1000;
const noLinks: string[] = [];

type SheetKind = 'emoji' | 'forward' | 'task' | 'activity' | 'meeting' | 'reactions' | 'readers' | 'document';

export function ThreadView({
  channelId,
  twoPane,
  focusMessage,
  onOpenChannel,
  onBack,
  bubble = false,
  settled = true,
}: {
  channelId: number;
  twoPane: boolean;
  settled?: boolean;
  focusMessage?: number | null;
  onOpenChannel: (id: number) => void;
  onBack?: () => void;
  bubble?: boolean;
}) {
  const { t } = useTranslation('chat');
  const { colors } = useTheme();
  const largeText = useLargeText();
  const [notifying, setNotifying] = useState(false);
  const [threadMenu, setThreadMenu] = useState(false);
  const [away, setAway] = useState<Away | null>(null);
  useEffect(
    () =>
      onRealtimeNotifications((notification) => {
        const next = notification.type === 'simple_notification' ? awayFrom(notification.payload) : null;
        if (next && next.channelId === channelId) setAway(next);
      }),
    [channelId],
  );
  const [workSheet, setWorkSheet] = useState(false);
  const { dayLabel, sameDay } = useChatFormat();
  const accountId = useChat((state) => state.accountId);
  const partnerId = useChat((state) => state.partnerId);
  const origin = useChat((state) => state.origin);
  const live = useChat((state) => threadOf(state, channelId));
  const [primed] = useState(() => ({ channelId, thread: primeThread(channelId, !!focusMessage || (!!accountId && readAnchor(accountId, channelId) !== null)) }));
  const known = useChat((state) => channelId in state.threads);
  const thread = (settled && known) || primed.channelId !== channelId ? live : primed.thread;
  const voiceCookie = useCookie();
  useEffect(
    () =>
      setVoiceNext((id) => {
        const found = nextVoiceAfter(threadOf(getChat(), channelId).messages, id, isPlayed);
        if (!found) return null;
        const { message, attachment } = found;
        return { id: voiceIdOf(attachment), uri: attachmentUrl(getChat().origin, attachment), headers: voiceCookie ?? undefined, meta: { title: message.author, channelId, messageId: message.id } };
      }),
    [channelId, voiceCookie],
  );
  const conversation = useChat((state) => conversationById(state, channelId));
  const allPending = useChat((state) => state.pending);
  const allDelivered = useChat((state) => state.delivered);
  const sent = useChat((state) => state.sent);
  const online = useChat((state) => state.online);
  const list = useRef<FlashListRef<Row>>(null);
  const foldScroll = useMemo<FoldScroll>(
    () => ({
      listTop: () => (list.current?.getNativeScrollRef() as { getBoundingClientRect?: () => { top: number } } | null)?.getBoundingClientRect?.().top ?? null,
      offset: () => list.current?.getAbsoluteLastScrollOffset() ?? 0,
      scrollBy: (delta) => {
        const current = list.current;
        if (current) current.scrollToOffset({ offset: Math.max(0, current.getAbsoluteLastScrollOffset() + delta), animated: false });
      },
      holdEnd: () => {
        const scroller = list.current?.getNativeScrollRef() as EndScroller | null | undefined;
        if (scroller) holdEnd(scroller);
      },
    }),
    [],
  );
  const reduceMotion = useReduceMotion();
  const composer = useRef<ComposerHandle>(null);
  const [acting, setActing] = useState<Message | null>(null);
  const [actingAt, setActingAt] = useState(0);
  const startActing = useCallback((message: Message) => {
    setActingAt(Date.now());
    setActing(message);
  }, []);
  const [sheet, setSheet] = useState<{ kind: SheetKind; message: Message } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [overlap, setOverlapState] = useState(lastOverlap);
  const setOverlap = useCallback((next: number) => {
    lastOverlap = next;
    setOverlapState(next);
  }, []);
  const [overlapOwner] = useState(() => ({}));
  useEffect(() => {
    setThreadOverlap(channelId, overlapOwner, overlap);
    return () => setThreadOverlap(channelId, overlapOwner, null);
  }, [channelId, overlap, overlapOwner]);
  const contentPadding = useCapsulePadding(space.md + overlap);
  const content = useMemo(() => [styles.content, { paddingBottom: contentPadding }], [contentPadding]);
  const features = useChat((state) => state.features);
  const team = useCan('team');
  const myUserId = useChat((state) => state.userId);
  const seeTranslations = useAutoTranslate(features.translateAuto && !!features.translateLanguage);
  const agentStore = useAgentCards(channelId);
  const recordStore = useRecordCards();
  const kaibotPartner = hasFeature(features, 'kaibot') ? features.kaibotPartnerId : null;
  const kaibotChat = kaibotPartner !== null && (conversation?.bot === 'kaibot' || (conversation?.type === 'chat' && conversation.partnerId === kaibotPartner));
  const botStore = useBotActions(kaibotChat);
  const agentsOn = hasFeature(features, 'agents');
  const cardsOn = hasFeature(features, 'cards');
  const lookOn = hasFeature(features, 'look');
  const agentIds = useMemo(() => new Set([...features.agentPartnerIds, ...(features.coworkerPartnerId ? [features.coworkerPartnerId] : [])]), [features.agentPartnerIds, features.coworkerPartnerId]);
  const olderWaiting = useRef(false);
  const shownWaiting = useRef<Message[] | null>(null);
  const watchVisible = useCallback((messages: Message[]) => {
    seeTranslations(messages);
    if (agentsOn) agentStore.want(messages.filter((message) => message.authorId !== null && agentIds.has(message.authorId)).map((message) => message.id));
    if (cardsOn) recordStore.want(messages.flatMap((message) => linksOfMessage(message, origin)));
    if (botStore) botStore.want(messages.filter((message) => message.authorId === kaibotPartner).map((message) => message.id));
  }, [seeTranslations, agentsOn, agentStore, agentIds, cardsOn, recordStore, origin, botStore, kaibotPartner]);
  const applyShown = useCallback(
    (messages: Message[]) => {
      watchVisible(messages);
      setShownMessages(messages.map((message) => message.id));
    },
    [watchVisible],
  );
  const openRecord = useCallback(
    (card: Pick<RecordCard, 'model' | 'id'>) => {
      if (card.model === 'ck.engagement') router.push({ pathname: '/program/[id]/coworker', params: { id: String(card.id) } });
      else void Linking.openURL(`${origin}/mail/view?model=${encodeURIComponent(card.model)}&res_id=${card.id}`);
    },
    [origin],
  );
  const linkedOn = hasFeature(features, 'linked_channels');
  useEffect(() => {
    if (agentsOn) void loadWorks(channelId);
  }, [agentsOn, channelId]);
  const [highlight, setHighlight] = useState<number | null>(focusMessage ?? null);

  const [startsAtBottom] = useState(() => !focusMessage && !(accountId && readAnchor(accountId, channelId)) && !(conversation?.unread ?? 0));
  useEffect(() => openThread(channelId, primed.channelId === channelId ? primed.thread.messages : undefined, startsAtBottom), [channelId, primed, startsAtBottom]);
  useEffect(() => {
    if (settled) fillThreadFromCache(channelId);
  }, [settled, channelId]);
  useEffect(() => (settled ? preparseBodies(thread.messages.map((message) => message.body)) : undefined), [settled, thread.messages]);
  useEffect(() => () => setShownMessages([]), [channelId]);

  const pending = useMemo(() => allPending.filter((item) => item.channelId === channelId), [allPending, channelId]);
  const delivered = useMemo(() => allDelivered.filter((item) => item.pending.channelId === channelId), [allDelivered, channelId]);
  const [floor, setFloor] = useState(() => (primed.channelId === channelId ? (primed.thread.messages[0]?.id ?? 0) : 0));
  const floorRef = useRef(floor);
  useEffect(() => {
    floorRef.current = floor;
  }, [floor]);
  const shownMessages = useMemo(() => (floor ? thread.messages.filter((message) => message.id >= floor) : thread.messages), [thread.messages, floor]);
  const rows = useMemo(() => buildRows(shownMessages, pending, delivered, sameDay, sent), [shownMessages, pending, delivered, sameDay, sent]);
  const rowsNow = useRef(rows);
  useEffect(() => {
    rowsNow.current = rows;
  }, [rows]);
  const revealHidden = useCallback(() => {
    const hidden = floorRef.current ? threadOf(getChat(), channelId).messages.filter((message) => message.id < floorRef.current) : [];
    if (!hidden.length) return false;
    floorRef.current = hidden[Math.max(0, hidden.length - olderStep)].id;
    setFloor(floorRef.current);
    return true;
  }, [channelId]);
  const showOlder = useCallback(() => {
    if (!revealHidden()) void loadOlder(channelId);
  }, [channelId, revealHidden]);
  const scrollSettle = useScrollSettle(
    useCallback(() => {
      if (olderWaiting.current) {
        olderWaiting.current = false;
        showOlder();
      }
      const waiting = shownWaiting.current;
      if (waiting) {
        shownWaiting.current = null;
        applyShown(waiting);
      }
    }, [showOlder, applyShown]),
  );
  const showOlderWhenStill = useCallback(() => {
    if (scrollSettle.isMoving()) {
      olderWaiting.current = true;
      return;
    }
    showOlder();
  }, [scrollSettle, showOlder]);
  const subThreads = useMemo(
    () => Object.entries(thread.subChannels).map(([messageId, id]) => ({ id, name: bodyPreview(thread.messages.find((message) => message.id === Number(messageId))?.body ?? '') || `#${id}` })),
    [thread.messages, thread.subChannels],
  );
  const byId = useMemo(() => new Map(thread.messages.map((message) => [message.id, message])), [thread.messages]);
  const gallery = useCallback(() => galleryOfMessages(threadOf(getChat(), channelId).messages), [channelId]);
  const coworkerAlias = thread.info?.coworkerName ?? null;
  const type = conversation?.type ?? (thread.info?.type as 'chat' | 'group' | 'channel' | undefined) ?? 'channel';
  const name = (type === 'chat' && coworkerAlias && conversation?.partnerId === features.coworkerPartnerId ? coworkerAlias : null) || conversation?.name || thread.info?.name || '';
  const twoPeople = type === 'chat';
  const newest = taskTarget(thread.messages);
  const taskMessage =
    newest && messageOptions(newest, { partnerId, features, channelType: type, inSubThread: !!thread.info?.parentId, now: newest.date, client: !team }).task ? newest : null;
  const status = usePartnerStatus(accountId, twoPeople ? conversation?.partnerId : null);

  const scrollTo = useCallback(
    (messageId: number) => {
      setFoldOpen(`m${messageId}`, true);
      void loadAround(channelId, messageId).then((found) => {
        if (!found) return;
        if (floorRef.current && messageId < floorRef.current) {
          floorRef.current = 0;
          setFloor(0);
        }
        requestAnimationFrame(() => {
          const all = threadOf(getChat(), channelId).messages;
          const index = buildRows(floorRef.current ? all.filter((message) => message.id >= floorRef.current) : all, [], [], sameDay).findIndex((row) => row.kind === 'message' && row.message.id === messageId);
          if (index >= 0) void list.current?.scrollToIndex({ index, animated: !reduceMotion, viewPosition: 0.4 });
        });
      });
    },
    [channelId, reduceMotion, sameDay],
  );

  useEffect(() => {
    if (focusMessage && thread.loaded) scrollTo(focusMessage);
  }, [focusMessage, thread.loaded, scrollTo]);

  useEffect(() => {
    if (!highlight) return;
    const timer = setTimeout(() => setHighlight(null), 2400);
    return () => clearTimeout(timer);
  }, [highlight]);

  const [initialIndex] = useState(() => {
    const anchor = accountId ? readAnchor(accountId, channelId) : null;
    if (!anchor) return undefined;
    const index = rows.findIndex((row) => row.kind === 'message' && row.message.id === anchor);
    return index >= 0 ? index : undefined;
  });

  const jumpTo = useCallback(
    (messageId: number) => {
      setHighlight(messageId);
      scrollTo(messageId);
    },
    [scrollTo],
  );

  const quotes = useMemo(() => {
    const out = new Map<number, Quote>();
    for (const message of thread.messages) {
      if (!message.parentId || out.has(message.parentId)) continue;
      const parent = byId.get(message.parentId);
      out.set(
        message.parentId,
        parent
          ? { author: parent.authorId === partnerId ? t('thread.you') : parent.author, authorId: parent.authorId, text: parent.rich ? richLabel(t, parent.rich) : bodyPreview(parent.body) || t('list.files', { count: parent.attachments.length }) }
          : { author: '', authorId: null, text: t('thread.olderMessage') },
      );
    }
    return out;
  }, [byId, partnerId, t, thread.messages]);
  const quoteOf = useCallback((message: Message): Quote => (message.parentId ? (quotes.get(message.parentId) ?? null) : null), [quotes]);

  const openSub = useCallback(
    async (message: Message) => {
      const sub = await openSubThread(channelId, message.id);
      if (sub) onOpenChannel(sub);
    },
    [channelId, onOpenChannel],
  );

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), noticeMs);
    return () => clearTimeout(timer);
  }, [notice]);

  const react = useReaction(setNotice);
  const reactTo = useCallback((message: Message, content: string) => void react(message, content), [react]);
  const openSubOf = useCallback((message: Message) => void openSub(message), [openSub]);
  const replyTo = useCallback((message: Message) => composer.current?.reply(message), []);
  const retry = useCallback((key: string) => void retrySend(key), []);
  const discard = useCallback((key: string) => void discardSend(key), []);

  const report = useCallback((result: Result<unknown>, done?: string) => {
    if (!result.ok) setNotice(failureText(t, result));
    else if (done) setNotice(done);
  }, [t]);

  const onAction = (action: MessageAction, message: Message) => {
    setActing(null);
    switch (action) {
      case 'reply':
        composer.current?.reply(message);
        return;
      case 'edit':
        composer.current?.edit(message);
        return;
      case 'copy':
        void Clipboard.setStringAsync(plainText(message.body)).then(() => setNotice(t('act.copied')));
        return;
      case 'link':
        void Clipboard.setStringAsync(messageLink(origin, message)).then(() => setNotice(t('act.linkCopied')));
        return;
      case 'sticker':
        if (message.rich && 'sticker' in message.rich) void setStickerFavorite(message.rich.sticker.id as number, true).then((result) => setNotice(result.ok ? t('act.stickerSaved') : failureText(t, result)));
        return;
      case 'thread':
        void openSub(message);
        return;
      case 'pin':
        void setPinned(message, !message.pinnedAt).then((result) => report(result, message.pinnedAt ? t('act.unpinned') : t('act.pinned')));
        return;
      case 'star':
        void toggleStar(message).then((result) => report(result, message.starred ? t('act.unstarred') : t('act.starred')));
        return;
      case 'translate':
        void toggleTranslation(message).then((result) => {
          if (!result.ok) report(result);
          else if (!result.value && !message.translated) setNotice(t('act.noTranslation'));
        });
        return;
      case 'unread':
        void markUnreadFrom(message).then((result) => {
          report(result);
          if (result.ok && onBack && !twoPane) onBack();
          else if (result.ok) setNotice(t('act.markedUnread'));
        });
        return;
      case 'delete':
        void confirm({ title: t('act.deleteTitle'), body: t('act.deleteBody'), cancel: t('act.cancel'), confirm: t('actions.delete'), danger: true, icon: 'trash', testID: 'message-delete-dialog' }).then(async (go) => {
          if (go) report(await removeMessage(message));
        });
        return;
      default:
        setSheet({ kind: action, message });
    }
  };

  const userScrolled = useRef(false);
  const newestId = thread.messages[thread.messages.length - 1]?.id ?? 0;
  const follow = useFollowBottom(channelId, list, `${newestId}:${pending.length}`, reduceMotion, startsAtBottom);
  const mySeen = thread.members.find((member) => member.partnerId === partnerId)?.seenMessageId ?? 0;
  const [line, setLine] = useState<number | null | undefined>(undefined);
  const [seenUpTo, setSeenUpTo] = useState<number | null>(null);
  const [loadsAtOpen] = useState(thread.loads);
  if (thread.loaded && line === undefined && (!online || lineKnown(thread.messages[0]?.id, mySeen, thread.loads > loadsAtOpen))) {
    setLine(newMessageLine(thread.messages, mySeen, partnerId));
    setSeenUpTo(mySeen);
  }
  const [wasAway, setWasAway] = useState(follow.away);
  if (wasAway !== follow.away) {
    setWasAway(follow.away);
    if (follow.away && seenUpTo !== null && newestId > seenUpTo) setSeenUpTo(newestId);
  }
  const seenHere = seenUpTo === null || follow.away ? seenUpTo : Math.max(seenUpTo, newestId);
  const seenFrom = seenHere === null ? null : seenSince(seenHere, mySeen);
  const unseen = useMemo(() => (seenFrom === null ? { count: 0, mentioned: false } : unseenSince(thread.messages, seenFrom, partnerId)), [thread.messages, seenFrom, partnerId]);
  const looked = useRef(false);
  const view = useRef<{ first: number; last: number; lastShown: boolean } | null>(null);
  const lookOnce = () => {
    if (looked.current || line === undefined || !view.current) return;
    looked.current = true;
    const target = line && !startsAtBottom && initialIndex === undefined && !focusMessage ? line : null;
    const lineIndex = target === null ? null : rowsNow.current.findIndex((row) => row.kind === 'message' && row.message.id === target);
    if (target !== null && opensAtLine(lineIndex, view.current)) {
      follow.leave();
      scrollTo(target);
    } else follow.onFirstLook(view.current.lastShown);
  };
  const lookWhenKnown = useEffectEvent(lookOnce);
  useEffect(() => {
    if (line !== undefined) lookWhenKnown();
  }, [line]);
  const followJump = follow.jump;
  const jumpLatest = useCallback(async () => {
    if (threadOf(getChat(), channelId).hasNewer) await loadLatest(channelId);
    followJump();
  }, [channelId, followJump]);
  const [shownList, setRevealed] = useState(false);
  const listShown = useSharedValue(0);
  const hasRows = rows.length > 0;
  const revealed = shownList || (!hasRows && settled && (live.loaded || !!live.error));
  const steady = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listMoved = useCallback(() => {
    if (shownList) return;
    if (steady.current) clearTimeout(steady.current);
    steady.current = setTimeout(() => setRevealed(true), steadyMs);
  }, [shownList]);
  useEffect(() => () => {
    if (steady.current) clearTimeout(steady.current);
  }, []);
  useEffect(() => {
    if (revealed) return;
    const timer = setTimeout(() => setRevealed(true), revealCapMs);
    return () => clearTimeout(timer);
  }, [revealed]);
  useEffect(() => {
    if (!revealed) return;
    listShown.set(reduceMotion ? 1 : withTiming(1, { duration: duration.quick, easing: easing.standard }));
  }, [revealed, reduceMotion, listShown]);
  const listFade = useAnimatedStyle(() => ({ opacity: listShown.get() }));
  const [waitedLong, setWaitedLong] = useState(false);
  useEffect(() => {
    if (revealed) return;
    const timer = setTimeout(() => setWaitedLong(true), loadingAfterMs);
    return () => clearTimeout(timer);
  }, [revealed]);
  useEffect(() => {
    if (!thread.loaded || !startsAtBottom || initialIndex !== undefined || focusMessage || userScrolled.current) return;
    requestAnimationFrame(() => void list.current?.scrollToEnd({ animated: false }));
  }, [thread.loaded, startsAtBottom, initialIndex, focusMessage]);
  const onSent = follow.jump;

  useEffect(() => {
    for (const row of rows) {
      if (row.kind === 'message' && row.key.startsWith('p-')) {
        const key = row.key.slice(2);
        requestAnimationFrame(() => stampSendShown(key));
      }
    }
  }, [rows]);

  useEffect(() => {
    for (const item of pending) {
      const started = takeSendStart(item.key);
      if (started === undefined) continue;
      requestAnimationFrame(() => console.log(`[kaitech-perf] send_visible_ms=${(performance.now() - started).toFixed(1)}`));
    }
  }, [pending]);

  const renderItem = useCallback(
    ({ item }: { item: Row }) => {
      if (item.kind === 'day') {
        return (
          <View style={styles.day} accessibilityRole="header">
            <View style={[styles.dayRule, { backgroundColor: colors.line }]} />
            <Text variant="footnote" tone="inkFaint" testID="thread-day">
              {dayLabel(item.date)}
            </Text>
            <View style={[styles.dayRule, { backgroundColor: colors.line }]} />
          </View>
        );
      }
      if (item.kind === 'pending') {
        return <PendingBubble pending={item.pending} offline={!online} origin={origin} onRetry={retry} onDiscard={discard} />;
      }
      const message = coworkerAlias && item.message.authorId !== null && item.message.authorId === features.coworkerPartnerId ? { ...item.message, author: coworkerAlias } : item.message;
      const mine = message.authorId === partnerId;
      const fromAgent = agentsOn && message.authorId !== null && agentIds.has(message.authorId);
      const urls = cardsOn ? linksOfMessage(message, origin) : noLinks;
      const ticks = mine && type !== 'channel' ? readState(message, thread.members, partnerId) : null;
      const follows = item.follows;
      const followsAgent = !!follows && agentsOn && follows.authorId !== null && agentIds.has(follows.authorId);
      return (
        <>
        {message.id === line ? (
          <View style={styles.day} testID="thread-new-line">
            <Text variant="label" tone="primary" style={[styles.dayPill, { backgroundColor: colors.surface2 }]}>
              {t('thread.newLine')}
            </Text>
          </View>
        ) : null}
        <MessageGroup
          agents={agentStore}
          records={recordStore}
          follows={followsAgent && follows ? follows.id : null}
          followsUrls={follows && cardsOn ? linksOfMessage(follows, origin) : noLinks}
          self={fromAgent ? message.id : null}
          selfUrls={urls}
          startsGroup={item.showAuthor}
          endsGroup={item.endsGroup}>
          {(startsGroup) => (
        <View style={highlight === message.id ? [styles.highlight, { backgroundColor: colors.select }] : undefined}>
          <MessageBubble
            message={message}
            mine={mine}
            showAuthor={startsGroup && !twoPeople}
            face={authorFace(twoPeople, startsGroup)}
            startsGroup={startsGroup}
            readState={ticks}
            quote={quoteOf(message)}
            origin={origin}
            hasThread={!!thread.subChannels[message.id]}
            onLongPress={startActing}
            onReply={accountId ? replyTo : undefined}
            onQuotePress={jumpTo}
            onReact={reactTo}
            onOpenThread={openSubOf}
            agent={fromAgent ? agentStore : null}
            agentTag={lookOn}
          />
          {fromAgent || urls.length ? (
            <MessageCards
              messageId={message.id}
              urls={urls}
              mine={mine}
              indent={!mine && !twoPeople}
              agents={fromAgent ? agentStore : null}
              records={urls.length ? recordStore : null}
              onOpen={openRecord}
            />
          ) : null}
          {botStore && message.authorId === kaibotPartner ? <KaiBotCard store={botStore} messageId={message.id} onOpen={openRecord} /> : null}
        </View>
          )}
        </MessageGroup>
        </>
      );
    },
    [accountId, agentIds, agentStore, agentsOn, botStore, kaibotPartner, cardsOn, coworkerAlias, features.coworkerPartnerId, lookOn, colors, dayLabel, discard, highlight, jumpTo, line, online, openRecord, openSubOf, origin, partnerId, quoteOf, reactTo, recordStore, replyTo, retry, startActing, t, thread.members, thread.subChannels, twoPeople, type],
  );

  const typing = thread.typing;
  const subtitle = typing.length
    ? t('thread.typing', { name: typing.map((typist) => typist.name.split(' ')[0]).join(', '), count: typing.length })
    : kaibotChat
      ? t('kaibot.subtitle')
      : type === 'chat'
      ? (status ?? t('thread.kind.chat'))
      : thread.info?.memberCount
        ? t(`thread.members.${type === 'group' ? 'group' : 'channel'}`, { count: thread.info.memberCount })
        : t(`thread.kind.${type === 'group' ? 'group' : 'channel'}`);
  const shownStatus = !typing.length && twoPeople && !kaibotChat && status ? status : null;

  const parentId = thread.info?.parentId ?? null;
  const back = twoPane ? (parentId ? () => onOpenChannel(parentId) : undefined) : onBack;
  const header = (
    <ThreadHeader
      channelId={channelId}
      name={name}
      subtitle={subtitle}
      typing={typing.length > 0}
      largeText={largeText}
      status={shownStatus}
      call={team && !bubble && (type === 'chat' || type === 'group' || type === 'channel')}
      onBack={back}
      onInfo={bubble ? undefined : () => router.push({ pathname: '/chat-info/[id]', params: { id: String(channelId) } })}
      onMore={() => setThreadMenu(true)}
    />
  );

  const empty = revealed ? (
    <View style={styles.empty}>
      <Text variant="callout" tone="inkSoft" style={styles.center}>
        {live.error ? t(`errors.${live.error === 'network' ? 'network' : 'load'}`) : t('thread.empty')}
      </Text>
    </View>
  ) : null;

  return (
    <GalleryContext.Provider value={gallery}>
    <SafeAreaView edges={twoPane ? ['right'] : ['left', 'right']} style={[styles.flex, { backgroundColor: colors.canvas }]} testID={`thread-${channelId}`}>
      <Behind>
      {header}
      {thread.info?.link && linkedOn ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => thread.info?.link && openRecord(thread.info.link)}
          style={[styles.linked, { backgroundColor: colors.surface2, borderBottomColor: colors.line }]}
          testID="linked-bar">
          <Icon name={thread.info.link.model === 'ck.engagement' ? 'compass' : 'doc'} size={20} color={colors.inkSoft} />
          <Text variant="footnote" tone="inkSoft" numberOfLines={1} style={styles.flex}>
            {t(thread.info.link.model === 'ck.engagement' ? 'linked.programme' : 'linked.project')} · {thread.info.link.name}
          </Text>
        </Pressable>
      ) : null}
      {away ? (
        <Banner
          tone="warn"
          icon="bellOff"
          text={away.message}
          action={
            away.canTurnOn
              ? {
                  label: t('info.cw.switchOn'),
                  onPress: () =>
                    void setCoworker(channelId, away.reason === 'muted' ? { mute: null } : { mode: 'mention' }).then((done) => {
                      setAway(null);
                      setNotice(done.ok ? t('info.cw.backOn') : failureText(t, done));
                    }),
                  testID: 'thread-coworker-on',
                }
              : { label: t('info.cw.dismiss'), onPress: () => setAway(null), testID: 'thread-coworker-dismiss' }
          }
          testID="thread-coworker-away"
        />
      ) : null}
      {agentsOn ? <WorkBar works={thread.works} onPress={() => setWorkSheet(true)} /> : null}
      <VoiceMiniBar hideFor={channelId} />
      </Behind>
      <KeyboardAvoidingView behavior="padding" automaticOffset style={styles.flex}>
        <Behind style={styles.flex}>
          <ChatBackground channelId={channelId} />
          <Animated.View style={[styles.flex, listFade]} onLayout={follow.onResize}>
          <FoldScrollContext.Provider value={foldScroll}>
          <FlashList
            ref={list}
            data={rows}
            keyExtractor={(item) => item.key}
            getItemType={rowType}
            renderItem={renderItem}
            onLoad={listMoved}
            onContentSizeChange={() => {
              listMoved();
              follow.onContentSize();
            }}
            initialScrollIndex={initialIndex}
            showsVerticalScrollIndicator={false}
            maintainVisibleContentPosition={{ startRenderingFromBottom: true }}
            onScroll={follow.onScroll}
            scrollEventThrottle={32}
            onScrollBeginDrag={() => {
              userScrolled.current = true;
              follow.onHand();
              scrollSettle.onDragStart();
            }}
            onScrollEndDrag={(event) => {
              follow.onDragEnd(event);
              scrollSettle.onDragEnd(event);
            }}
            onMomentumScrollBegin={scrollSettle.onMomentumScrollBegin}
            onMomentumScrollEnd={() => {
              follow.onMomentumEnd();
              scrollSettle.onMomentumScrollEnd();
            }}
            onStartReached={showOlderWhenStill}
            onStartReachedThreshold={0.6}
            onEndReached={thread.hasNewer ? () => void fetchNewer(channelId) : undefined}
            onViewableItemsChanged={({ viewableItems }) => {
              if (!accountId) return;
              const first = viewableItems.find((entry) => entry.item?.kind === 'message');
              const last = viewableItems[viewableItems.length - 1];
              const lastShown = !last || last.index === null || last.index >= rows.length - 1;
              if (viewableItems.length) {
                view.current = { first: viewableItems[0].index ?? 0, last: last?.index ?? rows.length - 1, lastShown };
                lookOnce();
              }
              writeAnchor(accountId, channelId, !follow.away || !first || first.item?.kind !== 'message' ? null : first.item.message.id);
              if (viewableItems.some((entry) => entry.index === 0)) {
                if (scrollSettle.isMoving()) olderWaiting.current = true;
                else revealHidden();
              }
              const shown = viewableItems.flatMap((entry) => (entry.item?.kind === 'message' ? [entry.item.message] : []));
              if (scrollSettle.isMoving()) {
                shownWaiting.current = shown;
              } else {
                applyShown(shown);
              }
            }}
            ListHeaderComponent={thread.loadingOlder ? <ActivityIndicator style={styles.older} color={colors.primary} /> : null}
            ListEmptyComponent={empty}
            drawDistance={drawDistance}
            contentContainerStyle={content}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            testID="thread-list"
          />
          </FoldScrollContext.Provider>
          </Animated.View>
          <JumpToLatest shown={follow.away && rows.length > 0 && (follow.far || unseen.count > 0)} count={unseen.count} mentioned={unseen.mentioned} bottom={overlap + space.md} onPress={() => void jumpLatest()} />
          {!revealed && waitedLong ? <ThreadLoading inset={overlap} /> : null}
        </Behind>
        {accountId ? (
          <View pointerEvents="box-none" style={[styles.composerWrap, { marginTop: -overlap }]}>
            <Composer
              key={channelId}
              ref={composer}
              accountId={accountId}
              channelId={channelId}
              messages={thread.messages}
              onSent={onSent}
              onNotice={setNotice}
              onOverlap={setOverlap}
              taskMessage={taskMessage}
              onTask={(message) => setSheet({ kind: 'task', message })}
            />
          </View>
        ) : null}
      </KeyboardAvoidingView>
      {notice ? (
        <Behind pointerEvents="none" style={styles.noticeWrap}>
          <Text variant="footnote" accessibilityLiveRegion="polite" style={[styles.notice, { backgroundColor: colors.ink, color: colors.canvas }]} testID="thread-notice">
            {notice}
          </Text>
        </Behind>
      ) : null}
      <MessageActions
        message={acting}
        mine={acting?.authorId === partnerId}
        readers={acting ? readersOf(acting, thread.members, partnerId) : 0}
        options={acting ? messageOptions(acting, { partnerId, features, channelType: type, inSubThread: !!thread.info?.parentId, now: actingAt, client: !team, documents: team }) : {}}
        onClose={() => setActing(null)}
        onReact={(message, content) => void react(message, content)}
        onAction={onAction}
      />
      {sheet?.kind === 'emoji' ? (
        <EmojiPicker
          selected={sheet.message.reactions.filter((reaction) => reaction.mine).map((reaction) => reaction.content)}
          onClose={() => setSheet(null)}
          onPick={(emoji) => {
            const target = sheet.message;
            setSheet(null);
            void react(target, emoji);
          }}
        />
      ) : null}
      {sheet?.kind === 'reactions' ? <ReactionsSheet message={byId.get(sheet.message.id) ?? sheet.message} onClose={() => setSheet(null)} /> : null}
      {sheet?.kind === 'readers' ? <ReadersSheet message={sheet.message} onClose={() => setSheet(null)} /> : null}
      {sheet?.kind === 'forward' ? <ForwardSheet message={sheet.message} onClose={() => setSheet(null)} onDone={(text) => { setSheet(null); setNotice(text); }} /> : null}
      {sheet?.kind === 'task' ? <TaskSheet message={sheet.message} onClose={() => setSheet(null)} onDone={(text) => { setSheet(null); setNotice(text); }} /> : null}
      {sheet?.kind === 'document' ? <DocumentSheet message={sheet.message} onClose={() => setSheet(null)} onDone={(text) => { setSheet(null); setNotice(text); }} /> : null}
      {sheet?.kind === 'activity' ? <ActivitySheet message={sheet.message} onClose={() => setSheet(null)} onDone={(text) => { setSheet(null); setNotice(text); }} /> : null}
      {sheet?.kind === 'meeting' ? <MeetingSheet channelId={channelId} messageId={sheet.message.id} onClose={() => setSheet(null)} onDone={(text) => { setSheet(null); setNotice(text); }} /> : null}
      {threadMenu ? (
        <ThreadActionsSheet
          channelId={channelId}
          type={type}
          name={name}
          info={thread.info}
          features={features}
          myUserId={myUserId}
          muted={!!conversation?.mutedUntil}
          threads={subThreads}
          onClose={() => setThreadMenu(false)}
          onNotify={() => setNotifying(true)}
          onWork={agentsOn ? () => setWorkSheet(true) : undefined}
          onBackground={bubble ? undefined : () => router.push({ pathname: '/settings/background', params: { channel: String(channelId) } })}
          onMarkRead={() => {
            const last = thread.messages[thread.messages.length - 1];
            if (last) void chatClient()?.markAsRead(channelId, last.id).then(() => refreshConversations()).catch(() => undefined);
          }}
          onJump={(message) => jumpTo(message.id)}
          onOpenChannel={onOpenChannel}
          onTakeBack={(taken) => composer.current?.restore(taken.body, taken.partnerIds)}
          onNotice={setNotice}
          onLeft={() => {
            if (twoPane && parentId) onOpenChannel(parentId);
            else onBack?.();
          }}
        />
      ) : null}
      {workSheet ? <WorkSheet works={thread.works} myUserId={myUserId} onClose={() => setWorkSheet(false)} onJump={jumpTo} onNotice={setNotice} /> : null}
      {notifying ? (
        <NotifySheet
          channelId={channelId}
          notifications={type === 'chat' ? undefined : (thread.info?.notifications ?? null)}
          mutedUntil={conversation?.mutedUntil ?? null}
          onClose={() => setNotifying(false)}
        />
      ) : null}
    </SafeAreaView>
    </GalleryContext.Provider>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  content: { paddingVertical: space.md },
  day: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm, paddingHorizontal: space.lg },
  dayRule: { flex: 1, height: stroke.thin },
  dayPill: { paddingHorizontal: space.md, paddingVertical: space.xs, borderRadius: radius.pill, overflow: 'hidden' },
  highlight: { borderRadius: radius.md },
  older: { padding: space.md },
  empty: { padding: space.xxl, alignItems: 'center', justifyContent: 'center' },
  linked: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: touchTarget, paddingHorizontal: space.md, borderBottomWidth: stroke.hairline },
  noticeWrap: { position: 'absolute', left: 0, right: 0, bottom: 96, alignItems: 'center', paddingHorizontal: space.lg },
  notice: { paddingHorizontal: space.lg, paddingVertical: space.sm, borderRadius: radius.pill, overflow: 'hidden', maxWidth: 480, textAlign: 'center' },
  composerWrap: { width: '100%', maxWidth: readableWidth + 2 * space.lg, alignSelf: 'center' },
});
