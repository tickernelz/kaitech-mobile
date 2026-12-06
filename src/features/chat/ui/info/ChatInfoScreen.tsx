import * as Clipboard from 'expo-clipboard';
import { useFocusEffect, useRouter } from 'expo-router';
import { Children, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, BackHandler, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useCan } from '../../../../auth/useAccess';
import { useCapsulePadding } from '../../../../layout/capsuleRoom';
import { useBottomInset } from '../../../../ui/insets';
import { readableWidth, useLargeText } from '../../../../layout/windowClass';
import { radius, space, stroke, type as typography, useTheme } from '../../../../theme';
import { Banner } from '../../../../ui/Banner';
import { Card, Chip, Segmented } from '../../../../ui/Blocks';
import { Button } from '../../../../ui/Button';
import { confirm, choose } from '../../../../ui/dialog';
import { Icon, type IconName } from '../../../../ui/icons';
import { Divider, Row, Section } from '../../../../ui/List';
import { RowIcon } from '../../../../ui/RowIcon';
import { IconButton } from '../../../../ui/IconButton';
import { Pressable } from '../../../../ui/Pressable';
import { PushHeader } from '../../../../ui/PushHeader';
import { SearchField } from '../../../../ui/SearchField';
import { Text } from '../../../../ui/Text';
import { touchTarget } from '../../../../ui/touch';
import { startCall } from '../../../call/call';
import { usePartnerStatus } from '../../../people/statuses';
import { conversationById, getChat, useChat } from '../../chat';
import {
  chatLink,
  keepInfo,
  keptInfo,
  coworkerFrom,
  fetchChatInfo,
  instructionsFrom,
  leaveChat,
  resetCoworker,
  setCoworker,
  undoValues,
  type CoworkerSettings,
  type CoworkerValues,
  fetchMembers,
  fetchRevisions,
  memberActions,
  membersPage,
  removeMember,
  restoreRevision,
  setMemberRole,
  writeInstructions,
  type ChatInfo,
  type InfoMember,
  type MemberAction,
  type Revision,
} from '../../chatInfo';
import type { Failure } from '../../messageActions';
import { selectChannel } from '../../selection';
import { failureText } from '../actions/failure';
import { SearchSheet } from '../thread/ListSheets';
import { InviteSheet } from '../thread/MembersSheet';
import { RenameSheet } from '../thread/RenameSheet';
import { NotifySheet } from '../NotifySheet';
import { Avatar } from '../Avatar';
import { MediaTab } from './MediaTab';

type Tab = 'members' | 'media' | 'settings';
type Panel = 'main' | 'editor' | 'history' | 'coworkerHistory' | 'name';
type Notice = { text: string; action?: { label: string; onPress: () => void } };

const groupTabs: Tab[] = ['members', 'media', 'settings'];
const directTabs: Tab[] = ['media', 'settings'];

export function ChatInfoScreen({ channelId, twoPane, onClose }: { channelId: number; twoPane: boolean; onClose: () => void }) {
  const { t, i18n } = useTranslation('chat');
  const { colors } = useTheme();
  const router = useRouter();
  const inset = useBottomInset(0);
  const scrollBottom = useCapsulePadding(space.xxxl, inset);
  const largeText = useLargeText();
  const team = useCan('team');
  const conversation = useChat((state) => conversationById(state, channelId));
  const accountId = useChat((state) => state.accountId);
  const partnerStatus = usePartnerStatus(accountId, conversation?.type === 'chat' ? conversation.partnerId : null);
  const [cached] = useState(() => keptInfo(accountId, channelId));
  const [info, setInfo] = useState<ChatInfo | null>(cached?.info ?? null);
  const [loadedAt, setLoadedAt] = useState<number | null>(cached?.at ?? null);
  const [loading, setLoading] = useState(!cached);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [chosenTab, setTab] = useState<Tab | null>(null);
  const [panel, setPanel] = useState<Panel>('main');
  const [sheet, setSheet] = useState<'search' | 'notify' | 'rename' | null>(null);
  const [notice, setShown] = useState<Notice | null>(null);
  const setNotice = useCallback((text: string | null) => setShown(text ? { text } : null), []);
  const [descOpen, setDescOpen] = useState(false);
  const [picking, setPicking] = useState(false);

  const offline = !!failure && failure.code === 'network' && !!info;
  const can = offline || !info ? null : info.can;
  const kind = info?.kind ?? (conversation?.type === 'chat' ? 'chat' : conversation?.type ?? 'group');
  const direct = kind === 'chat';
  const name = (direct ? conversation?.name : info?.name) || conversation?.name || info?.name || '';
  const tabList = direct ? directTabs : groupTabs;
  const tab = chosenTab && tabList.includes(chosenTab) ? chosenTab : tabList[0];

  const apply = useCallback(
    (next: Awaited<ReturnType<typeof fetchChatInfo>>) => {
      setLoading(false);
      if (next.ok) {
        const at = Date.now();
        keepInfo(accountId, channelId, next.value, at);
        setInfo(next.value);
        setLoadedAt(at);
        setFailure(null);
      } else {
        setFailure(next);
      }
    },
    [accountId, channelId],
  );
  const load = useCallback(() => fetchChatInfo(channelId).then(apply), [channelId, apply]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setShown(null), notice.action ? 5000 : 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  const changeCoworker = async (values: CoworkerValues, shown: string, undo = true) => {
    if (!info?.coworker) return;
    const before = undo ? undoValues(info.coworker, Object.keys(values) as (keyof CoworkerValues)[]) : null;
    const done = await setCoworker(channelId, values);
    if (done.ok && done.value) {
      setInfo((current) => (current ? { ...current, coworker: done.value } : current));
      setShown({
        text: t('info.cw.changedTo', { value: shown }),
        action: before ? { label: t('info.cw.undo'), onPress: () => { setShown(null); void changeCoworker(before, t('info.cw.earlier'), false); } } : undefined,
      });
    } else if (!done.ok) {
      setShown({ text: t('info.cw.notSaved', { reason: failureText(t, done) }), action: { label: t('info.retry'), onPress: () => { setShown(null); void changeCoworker(values, shown, undo); } } });
    }
  };

  const resetSettings = async () => {
    const thread = info?.kind === 'thread';
    const go = await confirm({
      title: thread ? t('info.cw.followTitle', { name: info?.parent?.name ?? '' }) : t('info.cw.resetTitle'),
      body: t('info.cw.resetBody'),
      cancel: t('act.cancel'),
      confirm: thread ? t('info.cw.follow') : t('info.cw.reset'),
      icon: 'retry',
      testID: 'chat-info-cw-reset-dialog',
    });
    if (!go) return;
    const done = await resetCoworker(channelId);
    if (done.ok && done.value) setInfo((current) => (current ? { ...current, coworker: done.value } : current));
    else if (!done.ok) setNotice(failureText(t, done));
  };

  const doLeave = async (heir: number | null) => {
    const done = await leaveChat(channelId, heir);
    if (!done.ok) return setNotice(failureText(t, done));
    if (!done.value.left) return;
    setPicking(false);
    if (twoPane) selectChannel(null);
    router.dismissTo('/');
  };

  const time = (at: number | null) => (at ? new Date(at).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }) : '');
  const meta = !info
    ? ''
    : direct
      ? (partnerStatus ?? t('info.direct'))
      : t(kind === 'thread' ? 'info.metaThread' : kind === 'channel' ? 'info.metaChannel' : 'info.metaGroup', { count: info.memberCount });

  const openMessage = (messageId: number) => {
    setSheet(null);
    if (twoPane) {
      selectChannel(channelId, messageId);
      onClose();
    } else {
      router.dismissTo({ pathname: '/chat/[id]', params: { id: String(channelId), message: String(messageId) } });
    }
  };

  const copyLink = async () => {
    await Clipboard.setStringAsync(chatLink(getChat().origin, channelId));
    setNotice(t('info.linkCopied'));
  };

  const quick: { key: string; icon: IconName; label: string; onPress: () => void }[] = [];
  if (team && kind !== 'thread') quick.push({ key: 'call', icon: 'phone', label: t('info.call'), onPress: () => { router.push({ pathname: '/call/[id]', params: { id: String(channelId) } }); void startCall({ channelId, channelName: name }); } });
  if (team) quick.push({ key: 'search', icon: 'search', label: t('info.find'), onPress: () => setSheet('search') });
  quick.push({ key: 'link', icon: 'link', label: t('info.copyLink'), onPress: () => void copyLink() });
  quick.push({ key: 'mute', icon: conversation?.mutedUntil ? 'bellOff' : 'bell', label: conversation?.mutedUntil ? t('info.unmute') : t('info.mute'), onPress: () => setSheet('notify') });

  if (panel === 'editor' && info) {
    return <InstructionsEditor channelId={channelId} chatName={name} info={info} onClose={() => setPanel('main')} onSaved={(instructions) => { setInfo({ ...info, instructions }); setPanel('main'); }} />;
  }
  if ((panel === 'history' || panel === 'coworkerHistory') && info) {
    return (
      <HistoryPanel
        channelId={channelId}
        info={info}
        setting={panel === 'history' ? 'instructions' : null}
        canRestore={panel === 'history' ? !!can?.editInstructions : !!can?.editCoworker}
        time={time}
        onClose={() => setPanel('main')}
        onRestored={(setting, raw) => setInfo(setting === 'instructions' ? { ...info, instructions: instructionsFrom(raw) } : { ...info, coworker: coworkerFrom(raw) ?? info.coworker })}
      />
    );
  }
  if (panel === 'name' && info?.coworker) {
    return <NameEditor channelId={channelId} settings={info.coworker} onClose={() => setPanel('main')} onSaved={(coworker) => { setInfo({ ...info, coworker }); setPanel('main'); }} />;
  }

  return (
    <SafeAreaView edges={twoPane ? ['right', 'bottom'] : ['left', 'right', 'bottom']} style={[styles.flex, { backgroundColor: colors.canvas }]} testID="chat-info">
      <PushHeader
        title={t('info.title')}
        onBack={onClose}
        actions={can?.editInfo && !direct ? <IconButton icon="edit" label={t('info.edit')} onPress={() => setSheet('rename')} testID="chat-info-edit" /> : undefined}
        testID="chat-info-header"
      />
      {offline ? <Banner tone="neutral" icon="wifiOff" text={t('info.offline', { time: time(loadedAt) })} action={{ label: t('info.retry'), onPress: () => void load() }} testID="chat-info-offline" /> : null}
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: scrollBottom }]} stickyHeaderIndices={[1]}>
        <View style={styles.width}>
          <View style={styles.hero}>
            <Avatar name={name} seed={conversation?.partnerId ?? channelId} size={72} partnerId={direct ? conversation?.partnerId : undefined} photo={direct ? undefined : (conversation?.photo ?? null)} icon={kind === 'channel' ? 'hash' : kind === 'thread' ? 'thread' : kind === 'group' ? 'people' : undefined} />
            <Text variant="hero" style={styles.center} accessibilityRole="header" testID="chat-info-name">
              {name}
            </Text>
            {info ? (
              <Text variant="footnote" tone="inkSoft" style={styles.center} testID="chat-info-meta">
                {meta}
              </Text>
            ) : loading ? (
              <View style={[styles.bone, styles.boneMeta, { backgroundColor: colors.surface2 }]} />
            ) : null}
            {info?.parent ? (
              <Pressable accessibilityRole="link" onPress={() => (twoPane ? (selectChannel(info.parent!.id), onClose()) : router.dismissTo({ pathname: '/chat/[id]', params: { id: String(info.parent!.id) } }))} style={styles.parent} testID="chat-info-parent">
                <Text variant="callout" tone="link">
                  {t('info.partOf', { name: info.parent.name })}
                </Text>
              </Pressable>
            ) : null}
            {info?.description ? (
              <Pressable accessibilityRole="button" accessibilityHint={descOpen ? undefined : t('info.showAll')} onPress={() => setDescOpen(true)} disabled={descOpen}>
                <Text variant="callout" style={styles.center} numberOfLines={descOpen ? undefined : 3} testID="chat-info-description">
                  {info.description}
                </Text>
              </Pressable>
            ) : can?.editInfo && !direct ? (
              <Pressable accessibilityRole="button" onPress={() => setSheet('rename')} style={styles.parent} testID="chat-info-add-description">
                <Text variant="callout" tone="link">
                  {t(kind === 'thread' ? 'info.addDescriptionThread' : 'info.addDescription')}
                </Text>
              </Pressable>
            ) : null}
          </View>
          <View style={[styles.quick, largeText && styles.quickLarge]} testID="chat-info-quick">
            {quick.map((action) => (
              <Pressable key={action.key} accessibilityRole="button" accessibilityLabel={action.label} onPress={action.onPress} style={[styles.quickItem, largeText && styles.quickItemLarge]} testID={'chat-info-' + action.key}>
                <View style={[styles.quickIcon, { backgroundColor: colors.select }]} testID={'chat-info-' + action.key + '-tile'}>
                  <Icon name={action.icon} size={22} color={colors.selectInk} />
                </View>
                <Text variant="footnote" tone="inkSoft" numberOfLines={largeText ? 3 : 2} style={styles.center}>
                  {action.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
        <View style={[styles.tabs, !largeText && styles.tabsPad, { backgroundColor: colors.canvas }]} testID="chat-info-tabs">
          <Segmented options={tabList.map((item) => ({ value: item, label: t(`info.${item}`) }))} value={tab} onChange={setTab} inset={largeText ? space.lg : undefined} testID="chat-info-tab" />
        </View>
        <View style={styles.width}>
          {failure && !info ? (
            <View style={styles.tabBody}>
              <Problem text={failureText(t, failure)} onRetry={() => void load()} retry={t('info.retry')} />
            </View>
          ) : !info ? (
            <Skeleton />
          ) : tab === 'media' ? (
            <MediaTab channelId={channelId} counts={info.mediaCounts} />
          ) : tab === 'members' ? (
            <MembersTab channelId={channelId} info={info} can={can} team={team} picking={picking} onStopPicking={() => setPicking(false)} onPick={(member) => void (async () => {
              const go = await confirm({ title: t('info.heirTitle', { name: member.name }), body: t('info.heirBody', { name: member.name }), cancel: t('act.cancel'), confirm: t('info.heirConfirm'), danger: true, icon: 'leave', testID: 'chat-info-heir-dialog' });
              if (go) await doLeave(member.memberId);
            })()} onChanged={() => void load()} onNotice={setNotice} />
          ) : (
            <SettingsTab
              info={info}
              direct={direct}
              canEdit={!!can?.editInstructions}
              muted={!!conversation?.mutedUntil}
              time={time}
              onEdit={() => setPanel('editor')}
              onHistory={() => setPanel('history')}
              coworker={
                info.coworker ? (
                  <CoworkerSection
                    info={info}
                    settings={info.coworker}
                    canEdit={!!can?.editCoworker}
                    direct={direct}
                    onChange={(values, shown) => void changeCoworker(values, shown)}
                    onName={() => setPanel('name')}
                    onHistory={() => setPanel('coworkerHistory')}
                    onReset={() => void resetSettings()}
                  />
                ) : null
              }
              onNotify={() => setSheet('notify')}
              onProfile={info.peer ? () => router.push({ pathname: '/person/[id]', params: { id: String(info.peer!.partnerId), name } }) : undefined}
              onLeave={
                direct || offline
                  ? undefined
                  : async () => {
                      const heir = info.nextOwner;
                      if (heir) {
                        const picked = await choose({
                          title: t('info.leaveTitle', { name }),
                          body: t('info.leaveHeirBody', { name: heir.name }),
                          cancel: t('act.cancel'),
                          icon: 'leave',
                          testID: 'chat-info-leave-dialog',
                          choices: [
                            { key: 'leave', label: t('threadActions.leave'), tone: 'danger' },
                            { key: 'pick', label: t('info.pickOwner'), tone: 'plain' },
                          ],
                        });
                        if (picked === 'pick') {
                          setPicking(true);
                          setTab('members');
                          return;
                        }
                        if (picked !== 'leave') return;
                      } else {
                        const go = await confirm({ title: t('info.leaveTitle', { name }), body: t('threadActions.leaveBody'), cancel: t('act.cancel'), confirm: t('threadActions.leave'), danger: true, icon: 'leave', testID: 'chat-info-leave-dialog' });
                        if (!go) return;
                      }
                      await doLeave(null);
                    }
              }
            />
          )}
        </View>
      </ScrollView>
      {notice ? (
        <View style={[styles.toast, { backgroundColor: colors.ink }]} accessibilityLiveRegion="polite" testID="chat-info-notice">
          <Text variant="callout" style={[styles.flex, { color: colors.canvas }]}>
            {notice.text}
          </Text>
          {notice.action ? (
            <Pressable accessibilityRole="button" onPress={notice.action.onPress} style={styles.toastAction} testID="chat-info-notice-action">
              <Text variant="headline" style={{ color: colors.canvas }}>
                {notice.action.label}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {sheet === 'search' ? <SearchSheet channelId={channelId} onClose={() => setSheet(null)} onOpen={(message) => openMessage(message.id)} /> : null}
      {sheet === 'notify' ? <NotifySheet channelId={channelId} notifications={direct ? undefined : null} mutedUntil={conversation?.mutedUntil ?? null} onClose={() => setSheet(null)} /> : null}
      {sheet === 'rename' && info ? (
        <RenameSheet channelId={channelId} type={kind === 'thread' ? 'channel' : kind} name={name} description={info.description} onClose={() => setSheet(null)} onDone={(text) => { setSheet(null); setNotice(text); void load(); }} />
      ) : null}
    </SafeAreaView>
  );
}

function Problem({ text, retry, onRetry }: { text: string; retry: string; onRetry: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.problem, { backgroundColor: colors.dangerBand }]} accessibilityRole="alert" testID="chat-info-problem">
      <Text variant="callout" tone="dangerInk">
        {text}
      </Text>
      <Button label={retry} kind="secondary" onPress={onRetry} testID="chat-info-retry" />
    </View>
  );
}

function Skeleton() {
  const { colors } = useTheme();
  return (
    <View testID="chat-info-loading" accessibilityLabel="" importantForAccessibility="no-hide-descendants" style={styles.tabBody}>
      {[0, 1, 2, 3, 4].map((row) => (
        <View key={row} style={styles.row}>
          <View style={[styles.boneAvatar, { backgroundColor: colors.surface2 }]} />
          <View style={[styles.bone, { width: (62 - row * 8) + '%', backgroundColor: colors.surface2 }]} />
        </View>
      ))}
    </View>
  );
}

function MembersTab({
  channelId,
  info,
  can,
  team,
  picking,
  onPick,
  onStopPicking,
  onChanged,
  onNotice,
}: {
  channelId: number;
  info: ChatInfo;
  can: ChatInfo['can'] | null;
  team: boolean;
  picking: boolean;
  onPick: (member: InfoMember) => void;
  onStopPicking: () => void;
  onChanged: () => void;
  onNotice: (text: string) => void;
}) {
  const { t } = useTranslation('chat');
  const { colors } = useTheme();
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [members, setMembers] = useState<InfoMember[]>([]);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(true);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [ready, setReady] = useState(false);
  const [inviting, setInviting] = useState(false);
  const term = search.trim();
  const asked = useRef(term);

  const load = useCallback(
    async (offset: number) => {
      asked.current = term;
      const page = await fetchMembers(channelId, term, offset);
      if (asked.current !== term) return;
      setBusy(false);
      if (!page.ok) return setFailure(page);
      setFailure(null);
      setMembers((current) => (offset ? [...current, ...page.value.members] : page.value.members));
      setTotal(page.value.total);
      setReady(true);
    },
    [channelId, term],
  );
  const more = (offset: number) => {
    setBusy(true);
    void load(offset);
  };

  useEffect(() => {
    const timer = setTimeout(() => void load(0), term ? 250 : 0);
    return () => clearTimeout(timer);
  }, [load, term, info.memberCount]);

  const act = async (member: InfoMember) => {
    if (picking) {
      if (!member.isSelf && !member.isAgent && member.role !== null) onPick(member);
      return;
    }
    const actions = can ? memberActions(member, can) : member.isSelf || member.isAgent ? [] : (['message'] as MemberAction[]);
    if (!actions.length) return;
    const picked = await choose({
      title: member.name,
      cancel: t('act.cancel'),
      icon: 'people',
      testID: 'chat-info-member-actions',
      choices: actions.map((action) => ({ key: action, label: action === 'remove' && info.kind === 'thread' ? t('info.action.removeThread') : t(`info.action.${action}`), tone: action === 'remove' ? ('danger' as const) : ('plain' as const) })),
    });
    const action = actions.find((candidate) => candidate === picked);
    if (!action) return;
    if (action === 'message') {
      router.push({ pathname: '/person/[id]', params: { id: String(member.partnerId), name: member.name } });
      return;
    }
    if (action === 'remove') {
      const go = await confirm({
        title: t('info.removeTitle', { name: member.name }),
        body: t('info.removeBody', { name: member.name }),
        cancel: t('act.cancel'),
        confirm: t(info.kind === 'thread' ? 'info.action.removeThread' : 'info.action.remove'),
        danger: true,
        icon: 'minus',
        testID: 'chat-info-remove-dialog',
      });
      if (!go) return;
      const done = await removeMember(channelId, member.memberId);
      if (!done.ok) return onNotice(failureText(t, done));
      onNotice(t('info.removed', { name: member.name }));
      return onChanged();
    }
    const next = action === 'admin' || action === 'unown' ? 'admin' : action === 'owner' ? 'owner' : 'member';
    const done = await setMemberRole(channelId, member.memberId, next);
    if (!done.ok) return onNotice(failureText(t, done));
    setMembers((current) => current.map((item) => (item.memberId === member.memberId ? { ...item, role: done.value ?? next } : item)));
    onChanged();
  };

  const left = total - members.length;
  const adding = team && !!can?.addMembers && !term && !picking;
  return (
    <View testID="chat-info-members" style={[styles.tabBody, styles.tight]}>
      <Text variant="callout" tone="inkSoft" style={styles.count}>
        {t('info.memberCount', { count: total || info.memberCount })}
      </Text>
      {info.memberCount > 10 || term ? <SearchField label={t('info.searchMembers')} value={search} onChangeText={setSearch} returnKeyType="search" testID="chat-info-search" /> : null}
      {picking ? (
        <View style={[styles.band, { backgroundColor: colors.warnBand }]} accessibilityRole="alert" testID="chat-info-picking">
          <Text variant="callout" tone="warnInk" style={styles.flex}>
            {t('info.picking')}
          </Text>
          <Button label={t('info.stay')} kind="plain" onPress={onStopPicking} testID="chat-info-stay" />
        </View>
      ) : null}
      {failure ? <Problem text={failureText(t, failure)} retry={t('info.retry')} onRetry={() => more(0)} /> : null}
      {ready && !members.length && !failure ? (
        <Text variant="callout" tone="inkSoft" style={styles.count}>
          {t('info.noMatch', { search: term })}
        </Text>
      ) : null}
      {adding || members.length ? (
        <View style={[styles.list, { backgroundColor: colors.surface, borderColor: colors.line }]} testID="chat-info-member-list">
          {adding ? (
            <Pressable accessibilityRole="button" onPress={() => setInviting(true)} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surface2 }]} testID="chat-info-add">
              <RowIcon name="add" />
              <Text variant="row" style={styles.flex}>
                {t('info.addMembers')}
              </Text>
            </Pressable>
          ) : null}
          {members.map((member, index) => {
            const actions = can ? memberActions(member, can) : [];
            const tappable = picking ? !member.isSelf && !member.isAgent && member.role !== null : actions.length > 0 || (!member.isSelf && !member.isAgent);
            const label = [member.name, member.role === 'owner' || member.role === 'admin' ? t(`members.role.${member.role}`) : '', member.isAgent ? t('info.coworker') : '', member.isSelf ? t('info.you') : ''].filter(Boolean).join(', ');
            const content = (
              <>
                <Avatar name={member.name} seed={member.partnerId} size={40} partnerId={member.partnerId} />
                <View style={styles.flex}>
                  <Text variant="row">{member.name}</Text>
                  {member.isAgent || member.isSelf ? (
                    <Text variant="footnote" tone="inkSoft">
                      {member.isAgent ? t('info.coworker') : t('info.you')}
                    </Text>
                  ) : null}
                </View>
                {member.role === 'owner' || member.role === 'admin' ? (
                  <View testID={'chat-info-badge-' + member.partnerId}>
                    <Chip label={t(`members.role.${member.role}`)} tone={member.role === 'owner' ? 'select' : 'neutral'} />
                  </View>
                ) : null}
              </>
            );
            const testID = `chat-info-member-${member.partnerId}`;
            return (
              <View key={member.memberId}>
                {index || adding ? <Divider inset={tileInset} /> : null}
                {tappable ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => void act(member)} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surface2 }]} testID={testID}>
                    {content}
                  </Pressable>
                ) : (
                  <View accessible accessibilityLabel={label} style={styles.row} testID={testID}>
                    {content}
                  </View>
                )}
              </View>
            );
          })}
        </View>
      ) : null}
      {busy ? <ActivityIndicator color={colors.primary} style={styles.pad} /> : left > 0 ? (
        <Pressable accessibilityRole="button" onPress={() => more(members.length)} style={styles.more} testID="chat-info-more">
          <Text variant="headline" tone="link">
            {t('info.showMore', { count: Math.min(left, membersPage), total: left })}
          </Text>
        </Pressable>
      ) : null}
      {inviting ? <InviteSheet channelId={channelId} onClose={() => setInviting(false)} onDone={(text) => { setInviting(false); onNotice(text); onChanged(); }} /> : null}
    </View>
  );
}

function SettingsTab({ info, direct, canEdit, muted, time, coworker, onEdit, onHistory, onNotify, onProfile, onLeave }: { info: ChatInfo; direct: boolean; canEdit: boolean; muted: boolean; time: (at: number | null) => string; coworker: ReactNode; onEdit: () => void; onHistory: () => void; onNotify: () => void; onProfile?: () => void; onLeave?: () => void }) {
  const { t } = useTranslation('chat');
  const said = info.instructions;
  const by =
    said.via === 'coworker'
      ? said.askedBy
        ? t('info.byCoworkerFor', { name: said.askedBy, date: time(said.updatedOn) })
        : t('info.byCoworker', { date: time(said.updatedOn) })
      : said.via === 'restore'
        ? t('info.restoredBy', { name: said.updatedBy ?? '', date: time(said.updatedOn) })
        : t('info.changedBy', { name: said.updatedBy ?? '', date: time(said.updatedOn) });
  return (
    <View testID="chat-info-settings" style={styles.tabBody}>
      <View style={styles.group}>
        <Heading text={t('info.instructions')} />
        <Card testID="chat-info-instructions">
          {said.text ? (
            <>
              <Text variant="callout" numberOfLines={6}>
                {said.text}
              </Text>
              <Text variant="footnote" tone="inkSoft">
                {by}
              </Text>
            </>
          ) : (
            <>
              <Text variant="row">{t('info.noInstructions')}</Text>
              <Text variant="callout" tone="inkSoft">
                {t('info.noInstructionsBody')}
              </Text>
            </>
          )}
          <View style={styles.buttons}>
            {canEdit ? <Button label={said.text ? t('info.edit') : t('info.write')} kind={said.text ? 'secondary' : 'primary'} onPress={onEdit} testID="chat-info-instructions-edit" /> : null}
            {said.revisionId !== null || said.text ? <Button label={t('info.history')} kind="plain" onPress={onHistory} testID="chat-info-history" /> : null}
          </View>
        </Card>
        <Text variant="footnote" tone="inkSoft" style={styles.note}>
          {direct ? t('info.whoDirect') : t('info.whoGroup')}
        </Text>
      </View>
      {coworker}
      <Section title={t('info.conversation')}>
        <Rows>
          <SettingRow icon={muted ? 'bellOff' : 'bell'} title={t('info.notifications')} detail={muted ? t('info.mutedNow') : t('info.everyMessage')} onPress={onNotify} testID="chat-info-notifications" />
          {info.starred !== null ? <SettingRow icon="star" title={t('info.starred')} detail={info.starred ? t('info.starredCount', { count: info.starred }) : t('info.starredNone')} testID="chat-info-starred" /> : null}
          {direct && info.commonGroups !== null ? <SettingRow icon="people" title={t('info.commonGroups')} detail={info.commonGroups ? t('info.commonCount', { count: info.commonGroups }) : t('info.commonNone')} testID="chat-info-common" /> : null}
          {onProfile ? <SettingRow icon="contact" title={t('info.profile')} onPress={onProfile} testID="chat-info-profile" /> : null}
          {!direct && info.createdBy ? <SettingRow icon="clock" title={t('info.createdBy', { name: info.createdBy })} detail={time(info.createdOn)} testID="chat-info-created" /> : null}
        </Rows>
      </Section>
      {onLeave ? (
        <Section>
          <SettingRow icon="leave" title={t(info.kind === 'thread' ? 'info.leaveThread' : info.kind === 'channel' ? 'info.leaveChannel' : 'info.leaveGroup')} danger onPress={onLeave} testID="chat-info-leave" />
        </Section>
      ) : null}
    </View>
  );
}

const tileInset = space.md + 40 + space.md;

function Rows({ children }: { children: ReactNode }) {
  return Children.toArray(children).map((child, index) => (
    <View key={index}>
      {index ? <Divider inset={tileInset} /> : null}
      {child}
    </View>
  ));
}

function Heading({ text }: { text: string }) {
  return (
    <Text variant="headline" accessibilityRole="header" style={styles.heading}>
      {text}
    </Text>
  );
}

function SettingRow({ icon, title, detail, onPress, danger, testID }: { icon: IconName; title: string; detail?: string; onPress?: () => void; danger?: boolean; testID: string }) {
  const { colors } = useTheme();
  return (
    <Row
      leading={<RowIcon name={icon} tone={danger ? 'danger' : 'neutral'} />}
      title={title}
      detail={detail}
      tone={danger ? 'dangerInk' : 'ink'}
      onPress={onPress}
      trailing={onPress && !danger ? <Icon name="forward" size={20} color={colors.inkFaint} /> : undefined}
      testID={testID}
    />
  );
}


const settingKeys = ['mode', 'name', 'callers', 'mute', 'instructions'] as const;

function settingKey(setting: string): (typeof settingKeys)[number] {
  return settingKeys.find((key) => key === setting) ?? 'instructions';
}

function useSettingText() {
  const { t, i18n } = useTranslation('chat');
  return (setting: string, value: string): string => {
    if (setting === 'mode') return value === 'every' || value === 'off' || value === 'mention' ? t(`info.cw.mode.${value}`) : t('info.cw.byDefault');
    if (setting === 'callers') return value === 'managers' || value === 'everyone' ? t(`info.cw.callers.${value}`) : t('info.cw.byDefault');
    if (setting === 'name') return value || t('info.coworker');
    if (setting === 'mute') {
      if (!value) return t('info.cw.notMuted');
      if (value.startsWith('9999')) return t('info.cw.untilOn');
      return new Date(utcMs(value)).toLocaleString(i18n.language, { dateStyle: 'short', timeStyle: 'short' });
    }
    return value;
  };
}

function utcMs(value: string): number {
  return Date.parse(value.replace(' ', 'T') + 'Z');
}

function CoworkerSection({
  info,
  settings,
  canEdit,
  direct,
  onChange,
  onName,
  onHistory,
  onReset,
}: {
  info: ChatInfo;
  settings: CoworkerSettings;
  canEdit: boolean;
  direct: boolean;
  onChange: (values: CoworkerValues, shown: string) => void;
  onName: () => void;
  onHistory: () => void;
  onReset: () => void;
}) {
  const { t, i18n } = useTranslation('chat');
  const { colors } = useTheme();
  const thread = info.kind === 'thread';
  const follows = thread && settings.mode.source !== 'own' && settings.name.source !== 'own' && settings.callers.source !== 'own';
  const own = thread && !follows;
  const mode = settings.mode.effective ?? 'mention';
  const callers = settings.callers.effective ?? 'everyone';
  const mute = settings.mute;
  const muteText = !mute.active || !mute.effective
    ? t('info.cw.notMuted')
    : mute.effective.startsWith('9999')
      ? t('info.cw.mutedUntilOn')
      : t('info.cw.mutedUntil', { time: new Date(utcMs(mute.effective)).toLocaleTimeString(i18n.language, { timeStyle: 'short' }) });
  const by = settings.changedBy
    ? settings.askedBy
      ? t('info.cw.byCoworkerFor', { name: settings.askedBy })
      : t('info.cw.by', { name: settings.changedBy })
    : follows && info.parent
      ? t('info.cw.setIn', { name: info.parent.name })
      : t('info.cw.defaults');

  const pickMode = async () => {
    const modes = ['mention', 'every', 'off'] as const;
    const picked = await choose({
      title: t('info.cw.modeTitle'),
      body: t('info.cw.modeBody', { value: t(`info.cw.mode.${mode}`) }),
      cancel: t('act.cancel'),
      icon: 'chat',
      testID: 'chat-info-cw-mode-dialog',
      choices: modes.map((key) => ({ key, label: t(`info.cw.mode.${key}`), tone: key === 'off' ? ('danger' as const) : ('plain' as const) })),
    });
    const next = modes.find((key) => key === picked);
    if (next && next !== mode) onChange({ mode: next }, t(`info.cw.mode.${next}`));
  };
  const pickCallers = async () => {
    const options = ['everyone', 'managers'] as const;
    const picked = await choose({
      title: t('info.cw.callersTitle'),
      body: t('info.cw.now', { value: t(`info.cw.callers.${callers}`) }),
      cancel: t('act.cancel'),
      icon: 'people',
      testID: 'chat-info-cw-callers-dialog',
      choices: options.map((key) => ({ key, label: t(`info.cw.callers.${key}`), tone: 'plain' as const })),
    });
    const next = options.find((key) => key === picked);
    if (next && next !== callers) onChange({ callers: next }, t(`info.cw.callers.${next}`));
  };
  const pickMute = async () => {
    const options = ['1h', '8h', 'until_on'] as const;
    const picked = await choose({
      title: t('info.cw.muteTitle'),
      body: t('info.cw.muteBody', { value: muteText }),
      cancel: t('act.cancel'),
      icon: 'bellOff',
      testID: 'chat-info-cw-mute-dialog',
      choices: [
        ...(mute.active ? [{ key: 'on', label: t('info.cw.switchOn'), tone: 'primary' as const }] : []),
        ...options.map((key) => ({ key, label: t(`info.cw.mute.${key}`), tone: 'plain' as const })),
      ],
    });
    if (picked === 'on') return onChange({ mute: null }, t('info.cw.notMuted'));
    const next = options.find((key) => key === picked);
    if (next) onChange({ mute: next }, t(`info.cw.mute.${next}`));
  };

  return (
    <View testID="chat-info-coworker" style={styles.group}>
      <Heading text={t('info.cw.title')} />
      {follows || own ? (
        <View style={[styles.band, { backgroundColor: colors.select }]} testID="chat-info-cw-source">
          <Icon name="thread" size={20} color={colors.selectInk} />
          <Text variant="callout" tone="selectInk" style={styles.flex}>
            {follows ? t('info.cw.follows', { name: info.parent?.name ?? '' }) : t('info.cw.own')}
          </Text>
          {canEdit ? (
            <Button
              label={follows ? t('info.cw.setOwn') : t('info.cw.followAgain')}
              kind="plain"
              onPress={
                follows
                  ? () => {
                      const values: CoworkerValues = {};
                      if (settings.mode.source === 'parent') values.mode = settings.mode.effective;
                      if (settings.name.source === 'parent') values.name = settings.name.effective;
                      if (settings.callers.source === 'parent') values.callers = settings.callers.effective;
                      onChange(values, t('info.cw.own'));
                    }
                  : onReset
              }
              testID="chat-info-cw-source-action"
            />
          ) : null}
        </View>
      ) : null}
      <Section>
        <Rows>
          <SettingRow icon="contact" title={t('info.cw.name')} detail={settings.name.effective ?? t('info.coworker')} onPress={canEdit ? onName : undefined} testID="chat-info-cw-name" />
          <SettingRow icon="chat" title={t('info.cw.modeRow')} detail={t(`info.cw.mode.${mode}`)} onPress={canEdit ? () => void pickMode() : undefined} testID="chat-info-cw-mode" />
          {direct ? null : <SettingRow icon="people" title={t('info.cw.callersRow')} detail={t(`info.cw.callers.${callers}`)} onPress={canEdit ? () => void pickCallers() : undefined} testID="chat-info-cw-callers" />}
          <SettingRow icon={mute.active ? 'bellOff' : 'bell'} title={t('info.cw.muteRow')} detail={muteText} onPress={canEdit ? () => void pickMute() : undefined} testID="chat-info-cw-mute" />
        </Rows>
      </Section>
      <Text variant="footnote" tone="inkSoft" style={styles.note}>
        {by}
      </Text>
      {canEdit ? null : (
        <Text variant="footnote" tone="inkSoft" style={styles.note}>
          {direct ? t('info.whoDirect') : t('info.cw.who')}
        </Text>
      )}
      <View style={styles.buttons}>
        <Button label={t('info.history')} kind="plain" onPress={onHistory} testID="chat-info-cw-history" />
        {canEdit && !follows && settings.changedBy ? <Button label={t('info.cw.reset')} kind="plain" onPress={onReset} testID="chat-info-cw-reset" /> : null}
      </View>
    </View>
  );
}

function NameEditor({ channelId, settings, onClose, onSaved }: { channelId: number; settings: CoworkerSettings; onClose: () => void; onSaved: (settings: CoworkerSettings) => void }) {
  const { t } = useTranslation('chat');
  const { colors } = useTheme();
  const [draft, setDraft] = useState(settings.name.value ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const length = draft.trim().length;
  const tooLong = length > settings.nameLimit;
  useFocusEffect(
    useCallback(() => {
      const back = BackHandler.addEventListener('hardwareBackPress', () => {
        onClose();
        return true;
      });
      return () => back.remove();
    }, [onClose]),
  );
  const save = async () => {
    setBusy(true);
    setError(null);
    const done = await setCoworker(channelId, { name: draft.trim() });
    setBusy(false);
    if (done.ok && done.value) onSaved(done.value);
    else if (!done.ok) setError(failureText(t, done));
  };
  const problem = tooLong ? t('info.cw.nameTooLong', { max: settings.nameLimit }) : error;
  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={[styles.flex, { backgroundColor: colors.canvas }]} testID="chat-info-name-editor">
      <PushHeader
        title={t('info.cw.name')}
        onBack={onClose}
        actions={<Button label={t('info.save')} busy={busy} disabled={tooLong || draft.trim() === (settings.name.value ?? '')} onPress={() => void save()} style={styles.saveButton} testID="chat-info-name-save" />}
        testID="chat-info-name-bar"
      />
      <View style={[styles.width, styles.editor]}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          autoFocus
          placeholder={t('info.coworker')}
          placeholderTextColor={colors.inkFaint}
          accessibilityLabel={t('info.cw.name')}
          selectionColor={colors.focus}
          onSubmitEditing={() => void save()}
          style={[typography.body, styles.nameInput, { color: colors.ink, backgroundColor: colors.surface, borderColor: problem ? colors.dangerInk : colors.line }]}
          testID="chat-info-name-input"
        />
        <Text variant="footnote" tone={problem ? 'dangerInk' : 'inkSoft'} accessibilityRole={problem ? 'alert' : undefined} accessibilityLiveRegion="polite" testID="chat-info-name-hint">
          {problem ?? t('info.cw.nameHint', { count: length, max: settings.nameLimit })}
        </Text>
      </View>
    </SafeAreaView>
  );
}

function InstructionsEditor({ channelId, chatName, info, onClose, onSaved }: { channelId: number; chatName: string; info: ChatInfo; onClose: () => void; onSaved: (instructions: ChatInfo['instructions']) => void }) {
  const { t } = useTranslation('chat');
  const { colors } = useTheme();
  const [draft, setDraft] = useState(info.instructions.text);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const length = draft.trim().length;
  const max = info.instructions.maxLength;
  const tooLong = length > max;
  const same = draft.trim() === info.instructions.text;
  const close = useCallback(async () => {
    if (same) return onClose();
    const go = await confirm({ title: t('info.discardTitle'), body: t('info.discardBody'), cancel: t('info.keepEditing'), confirm: t('info.discard'), danger: true, testID: 'chat-info-discard' });
    if (go) onClose();
  }, [same, onClose, t]);
  useFocusEffect(
    useCallback(() => {
      const back = BackHandler.addEventListener('hardwareBackPress', () => {
        void close();
        return true;
      });
      return () => back.remove();
    }, [close]),
  );
  const save = async () => {
    setBusy(true);
    setError(null);
    const done = await writeInstructions(channelId, draft);
    setBusy(false);
    if (done.ok) onSaved(done.value);
    else setError(failureText(t, done));
  };
  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={[styles.flex, { backgroundColor: colors.canvas }]} testID="chat-info-editor">
      <PushHeader
        title={t('info.instructions')}
        onBack={() => void close()}
        actions={<Button label={t('info.save')} busy={busy} disabled={tooLong || same} onPress={() => void save()} style={styles.saveButton} testID="chat-info-editor-save" />}
        testID="chat-info-editor-bar"
      />
      <ScrollView contentContainerStyle={[styles.width, styles.editor]} keyboardShouldPersistTaps="handled">
        <Text variant="callout" tone="inkSoft">
          {t('info.editorHint', { name: chatName })}
        </Text>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          multiline
          autoFocus
          textAlignVertical="top"
          accessibilityLabel={t('info.instructions')}
          selectionColor={colors.focus}
          style={[typography.body, styles.input, { color: colors.ink, backgroundColor: colors.surface, borderColor: tooLong ? colors.dangerInk : colors.line }]}
          testID="chat-info-editor-input"
        />
        <Text variant="footnote" tone={tooLong ? 'dangerInk' : 'inkSoft'} accessibilityLiveRegion="polite" testID="chat-info-editor-count">
          {t('info.counter', { count: length, max })}
        </Text>
        <Text variant="footnote" tone={tooLong || error ? 'dangerInk' : 'inkSoft'} accessibilityRole={tooLong || error ? 'alert' : undefined}>
          {tooLong ? t('info.tooLong', { max }) : (error ?? t('info.clearHint'))}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function HistoryPanel({ channelId, info, setting, canRestore, time, onClose, onRestored }: { channelId: number; info: ChatInfo; setting: string | null; canRestore: boolean; time: (at: number | null) => string; onClose: () => void; onRestored: (setting: string, raw: unknown) => void }) {
  const { t } = useTranslation('chat');
  const settingText = useSettingText();
  const { colors } = useTheme();
  const [items, setItems] = useState<Revision[]>([]);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(true);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [current, setCurrent] = useState(setting === 'instructions' ? info.instructions.revisionId : null);
  useFocusEffect(
    useCallback(() => {
      const back = BackHandler.addEventListener('hardwareBackPress', () => {
        onClose();
        return true;
      });
      return () => back.remove();
    }, [onClose]),
  );
  const load = useCallback(
    (offset: number) =>
      fetchRevisions(channelId, offset, setting).then((page) => {
        setBusy(false);
        if (!page.ok) return setFailure(page);
        setFailure(null);
        setItems((before) => (offset ? [...before, ...page.value.revisions] : page.value.revisions));
        setTotal(page.value.total);
      }),
    [channelId, setting],
  );
  useEffect(() => {
    void load(0);
  }, [load]);
  const restore = async (revision: Revision) => {
    const go = await confirm({ title: t('info.restoreTitle'), body: t('info.restoreBody'), cancel: t('act.cancel'), confirm: t('info.restore'), icon: 'retry', testID: 'chat-info-restore-dialog' });
    if (!go) return;
    const done = await restoreRevision(channelId, revision.id);
    if (!done.ok) return setFailure(done);
    if (revision.setting === 'instructions') setCurrent(instructionsFrom(done.value).revisionId);
    onRestored(revision.setting, done.value);
    setBusy(true);
    void load(0);
  };
  const who = (revision: Revision) =>
    revision.via === 'coworker'
      ? revision.askedBy
        ? t('info.revCoworkerFor', { name: revision.askedBy })
        : t('info.revCoworker')
      : revision.via === 'restore'
        ? t('info.revRestored', { name: revision.author })
        : !revision.text && revision.setting === 'instructions'
          ? t('info.revCleared', { name: revision.author })
          : revision.author;
  const isCurrent = (revision: Revision) =>
    revision.setting === 'instructions' && setting === 'instructions' ? revision.id === current : items.find((item) => item.setting === revision.setting) === revision;
  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={[styles.flex, { backgroundColor: colors.canvas }]} testID="chat-info-history-panel">
      <PushHeader title={setting === 'instructions' ? t('info.historyTitle') : t('info.cw.historyTitle')} onBack={onClose} />
      <ScrollView contentContainerStyle={[styles.width, styles.tabBody]}>
        {failure ? <Problem text={failureText(t, failure)} retry={t('info.retry')} onRetry={() => { setBusy(true); void load(0); }} /> : null}
        {items.length ? (
        <View style={[styles.list, { backgroundColor: colors.surface, borderColor: colors.line }]} testID="chat-info-revisions">
        {items.map((revision, index) => {
          const now = isCurrent(revision);
          return (
            <View key={revision.id}>
            {index ? <Divider inset={space.md + 10 + space.md} /> : null}
            <View style={styles.revision} testID={'chat-info-revision-' + revision.id}>
              <View style={[styles.dot, now ? { backgroundColor: colors.primary } : { borderColor: colors.edge, borderWidth: 2 }]} />
              <View style={styles.flex}>
                <Text variant="row">{who(revision)}</Text>
                <Text variant="footnote" tone="inkSoft">
                  {time(revision.date)}
                </Text>
                <Text variant="callout" tone={revision.text || revision.setting !== 'instructions' ? 'ink' : 'inkSoft'} numberOfLines={4} style={styles.revisionText}>
                  {revision.setting === 'instructions'
                    ? revision.text || t('info.noneText')
                    : t('info.cw.change', { setting: t(`info.cw.setting.${settingKey(revision.setting)}`), before: settingText(revision.setting, revision.previous), after: settingText(revision.setting, revision.text) })}
                </Text>
                {now ? (
                  <View style={styles.badgeStart}>
                    <Chip label={t('info.current')} tone="select" />
                  </View>
                ) : canRestore ? (
                  <Button label={t('info.restore')} kind="secondary" onPress={() => void restore(revision)} style={styles.badgeStart} testID={'chat-info-restore-' + revision.id} />
                ) : null}
              </View>
            </View>
          </View>
          );
        })}
        </View>
        ) : null}
        {busy ? <ActivityIndicator color={colors.primary} style={styles.pad} /> : items.length < total ? <Button label={t('info.older')} kind="plain" onPress={() => { setBusy(true); void load(items.length); }} /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  scroll: { paddingBottom: space.xxxl },
  width: { width: '100%', maxWidth: readableWidth, alignSelf: 'center' },
  hero: { alignItems: 'center', gap: space.xs, paddingHorizontal: space.xl, paddingTop: space.sm, paddingBottom: space.lg },
  parent: { minHeight: touchTarget, justifyContent: 'center', paddingHorizontal: space.sm },
  quick: { flexDirection: 'row', justifyContent: 'center', gap: space.sm, paddingHorizontal: space.lg, paddingBottom: space.xl },
  quickItem: { flex: 1, maxWidth: 88, alignItems: 'center', gap: space.xs, minHeight: touchTarget },
  quickLarge: { flexWrap: 'wrap', rowGap: space.lg },
  quickItemLarge: { flexBasis: '45%', maxWidth: undefined },
  quickIcon: { width: 48, height: 48, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' },
  tabs: { paddingVertical: space.sm },
  tabsPad: { paddingHorizontal: space.lg },
  tabBody: { paddingHorizontal: space.lg, paddingTop: space.sm, gap: space.xl },
  group: { gap: space.sm },
  heading: { paddingHorizontal: 2 },
  list: { borderRadius: radius.card, borderWidth: stroke.thin, overflow: 'hidden' },
  count: { paddingHorizontal: 2 },
  tight: { gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64, padding: space.md },
  badgeStart: { alignSelf: 'flex-start', marginTop: space.sm },
  more: { minHeight: touchTarget, alignItems: 'center', justifyContent: 'center' },
  pad: { padding: space.lg },
  bone: { height: 14, borderRadius: radius.sm },
  boneMeta: { width: 120, marginTop: space.xs },
  boneAvatar: { width: 40, height: 40, borderRadius: radius.pill },
  problem: { padding: space.lg, borderRadius: radius.card, gap: space.md },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.xs },
  note: { paddingHorizontal: 2 },
  toast: { position: 'absolute', left: space.lg, right: space.lg, bottom: space.xl, borderRadius: radius.md, paddingVertical: space.sm, paddingLeft: space.lg, paddingRight: space.xs, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  toastAction: { minHeight: touchTarget, minWidth: touchTarget, paddingHorizontal: space.md, alignItems: 'center', justifyContent: 'center' },
  band: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingLeft: space.md, borderRadius: radius.card },
  saveButton: { marginRight: space.sm },
  editor: { padding: space.lg, gap: space.sm },
  input: { minHeight: 240, borderWidth: stroke.thin, borderRadius: radius.field, padding: space.lg },
  revision: { flexDirection: 'row', gap: space.md, padding: space.md },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: space.sm },
  revisionText: { marginTop: space.xs },
  nameInput: { minHeight: 52, borderWidth: stroke.thin, borderRadius: radius.field, paddingHorizontal: space.lg },
});
