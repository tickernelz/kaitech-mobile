import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useFocusEffect, useRouter } from 'expo-router';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LayoutAnimation, StyleSheet, View } from 'react-native';
import { notify } from '../../../ui/dialog';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Pressable } from '../../../ui/Pressable';
import { useCapsulePadding } from '../../../layout/capsuleRoom';
import { useTabBarSpace } from '../../../layout/tabBar';
import { badgeText } from '../../../layout/tabs';
import { useOneLineUntilScaled } from '../../../layout/windowClass';
import { SearchButton, SettingsButton } from '../../../ui/SearchButton';
import { Banner } from '../../../ui/Banner';
import { radius, space, stroke, useTheme } from '../../../theme';
import { TopAppBar } from '../../../ui/AppBar';
import { Reveal } from '../../../ui/Reveal';
import { duration, useMotion } from '../../../theme/motion';
import { Refresh } from '../../../ui/Refresh';
import { Text } from '../../../ui/Text';
import { getChat, loadArchived, loadMoreConversations, refreshConversations, subscribeChat, useChat } from '../chat';
import { useBottomInset } from '../../../ui/insets';
import { IconButton } from '../../../ui/IconButton';
import { hasFeature } from '../features';
import { listed, listFilters, matches, mentionCount, type Filter } from '../listFilters';
import type { ChatFeatures } from '../features';
import { useUnreadConversations } from '../unread';
import { pushSupported } from '../push';
import type { Conversation } from '../types';
import { Avatar } from './Avatar';
import { useChatFormat } from './format';
import { VoiceMiniBar } from './VoiceNote';
import { previewText } from '../rich';
import { Icon } from '../../../ui/icons';
import { RowActions } from '../../../ui/RowActions';
import { conversationActions } from './conversationActions';
import { refreshStarred } from '../starred';
import { StarredSheet } from './thread/ListSheets';
import { ChatShortcuts } from './ChatShortcuts';
import { useLastProgramme } from '../../discovery/store';
import { readProgrammes } from '../../discovery/programmes';
import { useResource } from '../../../api/resource';
import { useCan } from '../../../auth/useAccess';
import { KaiBotAvatar } from '../../../ui/KaiBotAvatar';
import { chatRow, rowAvatar } from './chatRow';
import { KaiBotProgrammeRow, KaiBotRow } from './KaiBotRow';
import { openChatWith } from '../newConversation';
import { failureText } from './actions/failure';
import { ChipRow, FilterChip } from '../../../ui/Chips';
import { StateView } from '../../../ui/Blocks';

const listEnter = FadeIn.duration(duration.base);
const rowLayout = LayoutAnimation.create(duration.base, LayoutAnimation.Types.easeInEaseOut, LayoutAnimation.Properties.opacity);

function shownOf(conversations: Conversation[], archived: Conversation[] | null, filter: Filter, archive: boolean, features: ChatFeatures): Conversation[] {
  return archive ? (archived ?? []) : listed(conversations, features).filter((conversation) => matches(conversation, filter));
}

function idsOf(rows: Conversation[]): string {
  return rows.map((row) => row.id).join(',');
}

function useRowMotion(filter: Filter, archive: boolean, paneOpen: boolean) {
  const motion = useMotion(rowLayout);
  const list = useRef<FlashListRef<Conversation>>(null);
  const front = useRef(false);
  useFocusEffect(
    useCallback(() => {
      front.current = true;
      return () => {
        front.current = false;
      };
    }, []),
  );
  const animate = useCallback(() => {
    if (!motion || !front.current || paneOpen) return;
    list.current?.prepareForLayoutAnimationRender();
    LayoutAnimation.configureNext(motion);
  }, [motion, paneOpen]);
  useEffect(() => {
    let { conversations, archived, features } = getChat();
    let ids = idsOf(shownOf(conversations, archived, filter, archive, features));
    return subscribeChat(() => {
      const now = getChat();
      if (now.conversations === conversations && now.archived === archived && now.features === features) return;
      conversations = now.conversations;
      archived = now.archived;
      features = now.features;
      const next = idsOf(shownOf(conversations, archived, filter, archive, features));
      if (next === ids) return;
      const appended = next.startsWith(`${ids},`);
      ids = next;
      if (!appended) animate();
    });
  }, [filter, archive, animate]);
  return { list, animate };
}

function keyOf(conversation: Conversation): string {
  return String(conversation.id);
}

function usePreview() {
  const { t } = useTranslation('chat');
  const partnerId = useChat((state) => state.partnerId);
  return useCallback(
    (conversation: Conversation): { author: string; text: string } => {
      const last = conversation.last;
      if (!last) return { author: '', text: t('list.noMessages') };
      if (last.call) return { author: '', text: t('thread.call') };
      const mine = last.authorId === partnerId;
      const author = mine ? t('list.you') : conversation.type === 'chat' ? '' : last.author.split(' ')[0];
      const text = last.rich ? previewText(last.rich, (key) => t(key)) : last.text || (last.voice ? t('list.voice') : last.attachments ? t('list.files', { count: last.attachments }) : '');
      return { author, text };
    },
    [partnerId, t],
  );
}

const Row = memo(function Row({
  conversation,
  selected,
  pending,
  onOpen,
  inArchive,
  coworker,
}: {
  conversation: Conversation;
  selected: boolean;
  pending: number;
  onOpen: (id: number) => void;
  inArchive: boolean;
  coworker: boolean;
}) {
  const { t } = useTranslation('chat');
  const { colors } = useTheme();
  const { listTime } = useChatFormat();
  const preview = usePreview()(conversation);
  const lines = useOneLineUntilScaled();
  const unread = conversation.unread > 0;
  const muted = !!conversation.mutedUntil;
  const label = [
    conversation.name,
    unread ? t('list.unreadCount', { count: conversation.unread }) : '',
    muted ? t('info.mutedNow') : '',
    conversation.pinned ? t('thread.pinned') : '',
    preview.author ? `${preview.author}: ${preview.text}` : preview.text,
    listTime(conversation.last?.date ?? conversation.activityAt),
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <RowActions
      title={conversation.name}
      actions={conversationActions(t, conversation, inArchive)}
      start={['read', 'pin']}
      end={['archive', 'more']}
      testID={`conversation-${conversation.id}`}>
      {(bind) => (
    <Pressable
      {...bind}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={() => onOpen(conversation.id)}
      testID={`conversation-${conversation.id}`}
      style={({ pressed }) => [
        chatRow.row,
        { backgroundColor: selected ? colors.select : pressed ? colors.surface2 : colors.surface },
      ]}>
      {coworker ? (
        <KaiBotAvatar size={rowAvatar} />
      ) : (
        <Avatar
          name={conversation.name}
          seed={conversation.partnerId ?? conversation.id}
          size={rowAvatar}
          partnerId={conversation.type === 'chat' ? conversation.partnerId : undefined}
          photo={conversation.type === 'chat' ? undefined : (conversation.photo ?? null)}
        />
      )}
      <View style={chatRow.body}>
        <Text variant="row" numberOfLines={lines}>
          {conversation.name}
        </Text>
        <View style={chatRow.line}>
          {conversation.last?.call ? <Icon name="phone" size={16} color={colors.inkSoft} /> : null}
          <Text variant="callout" tone="inkSoft" numberOfLines={lines} style={styles.flex}>
            {pending ? (
              <Text variant="callout" tone="warnInk">
                {t('list.waiting', { count: pending })}{' '}
              </Text>
            ) : null}
            {preview.author ? `${preview.author}: ` : null}
            {preview.text}
          </Text>
        </View>
      </View>
      <View style={chatRow.side} testID={`row-side-${conversation.id}`}>
        <Text variant="footnote" tone="inkFaint">
          {listTime(conversation.last?.date ?? conversation.activityAt)}
        </Text>
        {unread ? (
          <View style={[chatRow.badge, { backgroundColor: muted ? colors.inkFaint : colors.primary }]} testID={`row-unread-${conversation.id}`}>
            <Text variant="label" maxFontSizeMultiplier={1.4} style={{ color: muted ? colors.surface : colors.onPrimary }}>
              {conversation.unread > 99 ? '99+' : conversation.unread}
            </Text>
          </View>
        ) : muted ? (
          <Icon name="bellOff" size={16} color={colors.inkFaint} />
        ) : conversation.pinned ? (
          <Icon name="pin" size={16} color={colors.inkFaint} />
        ) : null}
      </View>
    </Pressable>
      )}
    </RowActions>
  );
});

export function ConversationList({
  selectedId,
  onOpen,
  onNew,
  archive,
}: {
  selectedId: number | null;
  onOpen: (id: number, message?: number | null) => void;
  onNew: () => void;
  archive: boolean;
}) {
  const { t } = useTranslation(['chat', 'translation']);
  const { colors } = useTheme();
  const router = useRouter();
  const tabSpace = useTabBarSpace();
  const bottom = useBottomInset(0);
  const listBottom = useCapsulePadding((archive ? bottom : tabSpace) + space.sm);
  const conversations = useChat((state) => state.conversations);
  const loading = useChat((state) => state.listLoading);
  const loaded = useChat((state) => state.listLoaded);
  const error = useChat((state) => state.listError);
  const online = useChat((state) => state.online);
  const pending = useChat((state) => state.pending);
  const archivedSummary = useChat((state) => state.archivedSummary);
  const archived = useChat((state) => state.archived);
  const [chosen, setFilter] = useState<Filter>('all');
  const features = useChat((state) => state.features);
  const filters = useMemo(() => listFilters(hasFeature(features, 'chat_filters'), hasFeature(features, 'agents')), [features]);
  const filter = filters.includes(chosen) ? chosen : 'all';
  const [inStarred, setInStarred] = useState(false);
  const starred = useChat((state) => state.starred);
  const accountId = useChat((state) => state.accountId);
  const team = useCan('team');
  const clientHome = useCan('client.home');
  const programmes = useResource(team && !archive ? 'discovery.programmes' : null, readProgrammes, 60_000, true).data;
  const lastProgramme = useLastProgramme(accountId ?? null);
  const coworkerProgramme = programmes?.find((row) => row.id === lastProgramme) ?? programmes?.[0] ?? null;
  const coworkerPartner = features.coworkerPartnerId;
  const kaibotPartner = hasFeature(features, 'kaibot') ? features.kaibotPartnerId : null;
  const kaibotListed = kaibotPartner !== null && conversations.some((row) => row.bot === 'kaibot' || (row.type === 'chat' && row.partnerId === kaibotPartner));
  const [openingKaibot, setOpeningKaibot] = useState(false);
  const openKaibot = async () => {
    if (kaibotPartner === null || openingKaibot) return;
    setOpeningKaibot(true);
    const result = await openChatWith(kaibotPartner);
    setOpeningKaibot(false);
    if (result.ok) onOpen(result.value);
    else notify(failureText(t, result));
  };
  useEffect(() => {
    if (accountId) void refreshStarred();
  }, [accountId]);
  const waiting = useMemo(() => {
    const counts = new Map<number, number>();
    for (const item of pending) counts.set(item.channelId, (counts.get(item.channelId) ?? 0) + 1);
    return counts;
  }, [pending]);
  const shown = useMemo(() => shownOf(conversations, archived, filter, archive, features), [archived, conversations, filter, archive, features]);
  const { list, animate } = useRowMotion(filter, archive, selectedId !== null);
  const renderRow = useCallback(
    ({ item }: { item: Conversation }) => (
      <Row
        conversation={item}
        selected={item.id === selectedId}
        pending={waiting.get(item.id) ?? 0}
        onOpen={onOpen}
        inArchive={archive}
        coworker={item.bot === 'kaibot' || (item.type === 'chat' && item.partnerId !== null && (item.partnerId === coworkerPartner || item.partnerId === kaibotPartner))}
      />
    ),
    [selectedId, waiting, onOpen, archive, coworkerPartner, kaibotPartner],
  );
  const openArchive = () => {
    router.push('/archive');
    void loadArchived();
  };
  const unreadTotal = useUnreadConversations();
  const mentionTotal = useMemo(() => mentionCount(listed(conversations, features)), [conversations, features]);
  const emptyIn = useMotion(listEnter);

  const archiveBack = <IconButton icon="back" label={t('translation:row.back')} onPress={() => router.back()} testID="chat-archive-back" />;

  const shortcutCells =
    filter === 'all' && starred > 0 && !team
      ? [{ key: 'starred', icon: 'star' as const, label: t('starredList.title'), count: starred, onPress: () => setInStarred(true), testID: 'chat-starred-open' }]
      : [];
  const kaibotEntry = !archive && (filter === 'all' || filter === 'agent');
  const kaibotChat = team && kaibotPartner !== null;
  const kaibotShown = kaibotEntry && kaibotChat && !kaibotListed;
  const programmeShown = kaibotEntry && !kaibotChat && coworkerProgramme !== null;

  const archiveShown = filter === 'all' && !!archivedSummary && archivedSummary.count > 0;
  const archiveEntry = archivedSummary ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[t('rowActions.archivedTitle'), String(archivedSummary.count), archivedSummary.unread ? t('list.unreadCount', { count: archivedSummary.unread }) : ''].filter(Boolean).join(', ')}
        onPress={openArchive}
        testID="chat-archive-open"
        style={({ pressed }) => [styles.archiveEntry, { backgroundColor: pressed ? colors.surface2 : colors.surface, borderColor: colors.line }]}>
        <Icon name="archive" size={20} color={colors.inkSoft} />
        <Text variant="callout" style={styles.flex}>
          {t('rowActions.archivedTitle')}
        </Text>
        <Text variant="footnote" tone={archivedSummary.unread ? 'link' : 'inkFaint'} style={archivedSummary.unread ? styles.strong : undefined}>
          {archivedSummary.unread || archivedSummary.count}
        </Text>
      </Pressable>
    ) : null;

  const chips = filters.map((name) => {
    const on = filter === name;
    const total = name === 'unread' ? unreadTotal : name === 'mention' ? mentionTotal : 0;
    return (
      <FilterChip
        key={name}
        label={t(`list.filter.${name}`)}
        selected={on}
        accessibilityLabel={total ? `${t(`list.filter.${name}`)}, ${total}` : undefined}
        onPress={() => {
          if (name !== filter) animate();
          setFilter(name);
        }}
        testID={`chat-filter-${name}`}>
        {total ? (
          <Text variant="button" style={{ color: on ? colors.selectInk : colors.inkSoft }}>
            {badgeText({ count: total, more: false })}
          </Text>
        ) : null}
      </FilterChip>
    );
  });

  const header = (
    <View key={accountId ?? ''} style={[styles.header, { backgroundColor: colors.canvas }]}>
      <ChipRow inset={space.lg} role="tablist">
        {chips}
      </ChipRow>
      <Reveal shown={!online} gap={space.md}>
        <Banner tone="neutral" icon="wifiOff" text={pending.length ? t('list.offlineQueued', { count: pending.length }) : t('list.offline')} testID="chat-offline" />
      </Reveal>
      {!pushSupported ? (
        <View style={styles.gap}>
          <Banner tone="info" icon="bell" text={t('list.iosNoPush')} testID="chat-ios-push-note" />
        </View>
      ) : null}
      <Reveal shown={archiveShown} gap={space.md}>
        {archiveEntry}
      </Reveal>
      <Reveal shown={shortcutCells.length > 0} gap={space.md}>
        <ChatShortcuts cells={shortcutCells} />
      </Reveal>
      {kaibotShown ? (
        <View style={styles.bleed}>
          <KaiBotRow busy={openingKaibot} onPress={() => void openKaibot()} />
        </View>
      ) : programmeShown && coworkerProgramme ? (
        <View style={styles.bleed}>
          <KaiBotProgrammeRow programme={coworkerProgramme} onPress={() => router.push({ pathname: '/program/[id]/coworker', params: { id: String(coworkerProgramme.id) } })} />
        </View>
      ) : null}
    </View>
  );

  const settingsElsewhere = team || clientHome;
  const failed = !archive && !!error && !conversations.length;
  const waitingForList = (archive && archived === null) || (!archive && !failed && !loaded && loading);
  const coveredByKaiBot = filter === 'agent' && (kaibotShown || programmeShown) && !waitingForList && !failed;
  const empty = coveredByKaiBot ? null : (
    <Animated.View key={waitingForList ? 'loading' : `empty-${filter}`} entering={emptyIn}>
      {waitingForList ? (
        <StateView loading testID="chat-list" />
      ) : (
        <StateView
          empty={{
            title: archive ? t('rowActions.archivedEmpty') : failed ? t(`errors.${error === 'network' ? 'network' : 'load'}`) : t(`list.empty.${filter}`),
            icon: archive ? 'archive' : failed ? (error === 'network' ? 'cloudOff' : 'alert') : 'chat',
          }}
          testID="chat-list"
        />
      )}
    </Animated.View>
  );

  return (
    <View style={styles.flex} testID="chat-list">
      <TopAppBar
        title={archive ? t('rowActions.archivedTitle') : t('translation:tabs.chat')}
        navigation={archive ? archiveBack : null}
        actions={
          archive ? null : (
            <>
              <SearchButton />
              <IconButton icon="edit" label={t('newChat.title')} onPress={onNew} testID="chat-new" />
              {settingsElsewhere ? null : <SettingsButton />}
            </>
          )
        }
      />
      <VoiceMiniBar />
      <FlashList
        ref={list}
        data={shown}
        showsVerticalScrollIndicator={false}
        style={{ backgroundColor: colors.surface }}
        keyExtractor={keyOf}
        renderItem={renderRow}
        extraData={`${selectedId}|${pending.length}|${archive}`}
        contentContainerStyle={{ paddingBottom: listBottom }}
        ListHeaderComponent={archive ? null : header}
        ListEmptyComponent={empty}
        onEndReached={() => void (archive ? loadArchived(true) : loadMoreConversations())}
        onEndReachedThreshold={0.5}
        refreshControl={
          <Refresh
            onRefresh={() => {
              if (!archive) void refreshStarred();
              return archive ? loadArchived() : refreshConversations();
            }}
          />
        }
      />
      {inStarred ? (
        <StarredSheet
          onClose={() => setInStarred(false)}
          onOpen={(message) => {
            setInStarred(false);
            onOpen(message.channelId, message.id);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  archiveEntry: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48, paddingHorizontal: space.lg, borderRadius: radius.md, borderWidth: stroke.thin },
  strong: { fontWeight: '600' },
  header: { paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.sm },
  gap: { paddingTop: space.md },
  bleed: { marginHorizontal: -space.lg, marginBottom: -space.sm, paddingTop: space.sm },
});
