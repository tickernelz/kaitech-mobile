import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SectionList, StyleSheet, TextInput, View } from 'react-native';
import { Pressable } from '../../ui/Pressable';
import { useAlive } from '../../ui/useAlive';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSession } from '../../auth/session';
import { useCapsulePadding } from '../../layout/capsuleRoom';
import { useBottomInset } from '../../ui/insets';
import { readableWidth, useOneLineUntilScaled } from '../../layout/windowClass';
import { radius, space, stroke, type as typography, useTheme } from '../../theme';
import { RowActions } from '../../ui/RowActions';
import { Text } from '../../ui/Text';
import { textActions } from '../../ui/textActions';
import { search, type SearchHits } from '../discovery/api';
import { openConversation, rememberProgramme, useLastProgramme } from '../discovery/store';
import { Icon, type IconName } from '../../ui/icons';
import { useActivityOverview } from '../activity/useActivityOverview';
import { tasksMatching } from './tasks';
import { StateView } from '../../ui/Blocks';
import { joinChannel, preview, searchDirectory, type DirectoryHits } from './people';
import { ChipRow, FilterChip } from '../../ui/Chips';
import { RowIcon } from '../../ui/RowIcon';
import { useChat } from '../chat/chat';
import type { Conversation } from '../chat/types';
import { Avatar } from '../chat/ui/Avatar';
import { StarredSheet } from '../chat/ui/thread/ListSheets';
import type { Photo } from '../people/photo';
import { useCan } from '../../auth/useAccess';
import { searchFiles, type FileItem } from '../files/api';
import { tileOf } from '../files/format';

type Filter = 'all' | 'chat' | 'discovery' | 'mom' | 'people' | 'tasks' | 'files';
type Face = { name: string; seed: number; icon?: IconName; partnerId?: number; photo?: Photo | null };
type Hit = { key: string; icon: IconName; tone?: 'danger'; face?: Face; title: string; detail: string; open: () => void };

function faceOf(conversation: Conversation): Face {
  const chat = conversation.type === 'chat';
  return {
    name: conversation.name,
    seed: conversation.partnerId ?? conversation.id,
    icon: conversation.type === 'channel' ? 'hash' : conversation.type === 'group' ? 'people' : undefined,
    partnerId: chat ? (conversation.partnerId ?? undefined) : undefined,
    photo: chat ? undefined : (conversation.photo ?? null),
  };
}

const allFilters: Filter[] = ['all', 'chat', 'people', 'tasks', 'files', 'discovery', 'mom'];

const debounceMs = 300;
const leadSize = 40;
const capsuleHeight = 52;
const linkSlop = { top: 14, bottom: 14, left: space.md, right: space.md };
const maxLength = 64;

export function SearchScreen() {
  const { t } = useTranslation();
  const { t: tc } = useTranslation('chat');
  const { colors } = useTheme();
  const router = useRouter();
  const alive = useAlive();
  const { top } = useSafeAreaInsets();
  const lines = useOneLineUntilScaled();
  const { active } = useSession();
  const inset = useBottomInset(0);
  const listBottom = useCapsulePadding(space.lg, inset);
  const last = useLastProgramme(active?.id ?? null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [hits, setHits] = useState<SearchHits | null>(null);
  const [directory, setDirectory] = useState<DirectoryHits | null>(null);
  const [fileHits, setFileHits] = useState<{ words: string; files: FileItem[] } | null>(null);
  const team = useCan('team');
  const filters = team ? allFilters : allFilters.filter((one) => one !== 'files');
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);
  const words = q.trim();
  const mine = useActivityOverview();
  const taskHits = useMemo(() => tasksMatching(mine.data?.activities ?? [], words), [mine.data, words]);
  const conversations = useChat((state) => state.conversations);
  const starred = useChat((state) => state.starred);
  const [inStarred, setInStarred] = useState(false);
  const known = useMemo(() => new Map(conversations.map((conversation) => [conversation.id, conversation])), [conversations]);
  const faceFor = (id: number, name: string, icon?: IconName): Face => {
    const conversation = known.get(id);
    return conversation ? faceOf(conversation) : { name, seed: id, icon, photo: null };
  };

  useEffect(() => {
    if (!active || !words) return;
    let current = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const [found, people] = await Promise.all([search(active, words), searchDirectory(active, words).catch(() => ({ people: [], channels: [] }))]);
        if (current) {
          setHits(found);
          setDirectory(people);
          setError(null);
        }
      } catch (failure) {
        if (current) setError(failure);
      } finally {
        if (current) setLoading(false);
      }
      if (!current || !team) return;
      const files = await searchFiles(active, words).catch(() => []);
      if (current) setFileHits({ words, files });
    }, debounceMs);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [active, words, team]);

  const remember = (programme: number) => {
    if (active && programme) rememberProgramme(active.id, programme);
  };

  const shownHits = words ? hits : null;
  const shownPeople = words ? directory : null;
  const shownFiles = fileHits && fileHits.words === words ? fileHits.files : [];
  const openChannel = async (channel: DirectoryHits['channels'][number]) => {
    if (!active) return;
    if (!channel.member && channel.type === 'channel') await joinChannel(active, channel.id).catch(() => undefined);
    if (!alive()) return;
    router.navigate({ pathname: '/', params: { channel: String(channel.id) } });
  };
  const sections = shownHits
    ? [
        {
          key: 'tasks' as const,
          title: t('search.groups.tasks'),
          data: taskHits.map<Hit>((activity) => ({
            key: 'task-' + activity.id,
            icon: activity.state === 'overdue' ? 'flag' : 'task',
            tone: activity.state === 'overdue' ? ('danger' as const) : undefined,
            title: activity.summary || activity.typeName,
            detail: [t(`tasks.state.${activity.state}`), activity.resName].filter(Boolean).join(' · '),
            open: () => router.navigate({ pathname: '/tasks', params: { mode: 'tasks' } }),
          })),
        },
        {
          key: 'people' as const,
          title: t('search.groups.people'),
          data: [
            ...(shownPeople?.people ?? []).map<Hit>((person) => ({
              key: `person-${person.partnerId}`,
              icon: 'people',
              face: { name: person.name, seed: person.partnerId, partnerId: person.partnerId },
              title: person.name,
              detail: person.email || t('search.kind.person'),
              open: () => router.push({ pathname: '/person/[id]', params: { id: String(person.partnerId), name: person.name } }),
            })),
            ...(shownPeople?.channels ?? []).map<Hit>((channel) => ({
              key: `channel-${channel.id}`,
              icon: channel.type === 'group' ? 'people' : 'hash',
              face: faceFor(channel.id, channel.name, channel.type === 'group' ? 'people' : 'hash'),
              title: channel.name,
              detail: channel.member ? t('search.kind.channel') : t('search.kind.channelJoin'),
              open: () => void openChannel(channel),
            })),
          ],
        },
        {
          key: 'chat' as const,
          title: t('search.groups.chat'),
          data: shownHits.chat.map<Hit>((hit) => ({
            key: `chat-${hit.message_id}`,
            icon: 'chat',
            face: faceFor(hit.channel_id, hit.channel_name),
            title: hit.channel_name,
            detail: hit.author ? `${hit.author}: ${hit.text}` : hit.text,
            open: () => router.navigate({ pathname: '/', params: { channel: String(hit.channel_id), message: String(hit.message_id) } }),
          })),
        },
        {
          key: 'files' as const,
          title: t('search.groups.files'),
          data: shownFiles.map<Hit>((file) => ({
            key: `file-${file.id}`,
            icon: tileOf(file).icon,
            title: file.name,
            detail: t(`search.kind.file.${file.space}`),
            open: () => router.push({ pathname: '/files', params: { q: file.name.slice(0, 64), space: file.space, ...(file.project ? { project: String(file.project.id), projectName: file.project.name } : {}) } }),
          })),
        },
        {
          key: 'discovery' as const,
          title: t('search.groups.discovery'),
          data: shownHits.discovery.map<Hit>((hit) => ({
            key: `discovery-${hit.kind}-${hit.id}`,
            icon: hit.kind === 'card' ? 'decision' : hit.kind === 'conversation' ? 'sparkle' : 'doc',
            title: hit.title,
            detail: t(`search.kind.${hit.kind}`),
            open: () => {
              remember(hit.engagement_id);
              if (hit.kind === 'card') {
                router.push({ pathname: '/program/card/[id]', params: { id: String(hit.id), programme: String(hit.engagement_id) } });
              } else if (hit.kind === 'conversation') {
                if (active) openConversation(active.id, hit.engagement_id, hit.id);
                router.push({ pathname: '/program/[id]/coworker', params: { id: String(hit.engagement_id), conversation: String(hit.id) } });
              } else {
                router.navigate('/discovery');
              }
            },
          })),
        },
        {
          key: 'mom' as const,
          title: t('search.groups.mom'),
          data: shownHits.mom.map<Hit>((hit) => ({
            key: `mom-${hit.kind}-${hit.id}`,
            icon: 'meeting',
            title: hit.title,
            detail: t(`search.kind.${hit.kind}`),
            open: () => router.navigate({ pathname: '/mom', params: { [hit.kind]: String(hit.id), meeting: String(hit.meeting_id) } }),
          })),
        },
      ]
        .filter((section) => section.data.length && (filter === 'all' || filter === section.key))
        .map((section) => {
          const { shown, more } = preview(section.data, filter !== 'all');
          return { ...section, data: shown, total: section.data.length, more: more ? () => setFilter(section.key) : undefined };
        })
    : [];

  const counts: Record<Exclude<Filter, 'all'>, number> = {
    people: (shownPeople?.people.length ?? 0) + (shownPeople?.channels.length ?? 0),
    chat: shownHits?.chat.length ?? 0,
    discovery: shownHits?.discovery.length ?? 0,
    mom: shownHits?.mom.length ?? 0,
    tasks: shownHits ? taskHits.length : 0,
    files: shownHits ? shownFiles.length : 0,
  };

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/home'));
  const lead = (item: Hit) =>
    item.face ? (
      <Avatar name={item.face.name} seed={item.face.seed} icon={item.face.icon} partnerId={item.face.partnerId} photo={item.face.photo} size={leadSize} />
    ) : (
      <RowIcon name={item.icon} tone={item.tone} />
    );

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="search">
      <View style={{ paddingTop: top, backgroundColor: colors.spine }}>
        <View style={styles.bar} testID="search-bar">
          <View style={[styles.capsule, { backgroundColor: colors.surface2 }]}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('app.back')} onPress={goBack} style={styles.capsuleButton} testID="header-back">
              <Icon name="back" color={colors.inkSoft} />
            </Pressable>
            <TextInput
              autoFocus
              value={q}
              onChangeText={(text) => setQ(text.slice(0, maxLength))}
              returnKeyType="search"
              maxLength={maxLength}
              placeholder={t('search.placeholder')}
              placeholderTextColor={colors.inkFaint}
              accessibilityLabel={t('search.placeholder')}
              disableFullscreenUI
              selectionColor={colors.focus}
              style={[typography.bodyStrong, styles.input, !q && styles.inputEnd, { color: colors.ink }]}
              testID="search-input"
            />
            {q ? (
              <Pressable accessibilityRole="button" accessibilityLabel={t('search.clear')} onPress={() => setQ('')} style={styles.capsuleButton} testID="search-clear">
                <Icon name="close" size={20} color={colors.inkSoft} />
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
      <View style={styles.filters}>
        <ChipRow inset={space.lg} role="tablist" testID="search-filter">
          {filters.map((value) => (
            <FilterChip
              key={value}
              label={value === 'all' ? t('search.all') : t('search.filter', { name: t(`search.groups.${value}`), count: counts[value] })}
              selected={value === filter}
              onPress={() => setFilter(value)}
              testID={`search-filter-${value}`}
            />
          ))}
        </ChipRow>
      </View>
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.key}
        contentContainerStyle={[styles.list, { paddingBottom: listBottom }]}
        keyboardShouldPersistTaps="handled"
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={
          words && last ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/program/[id]/coworker', params: { id: String(last), prefill: words } })}
              testID="search-ask"
              style={({ pressed }) => [styles.ask, { backgroundColor: pressed ? colors.select : colors.surface2 }]}>
              <Icon name="sparkle" color={colors.selectInk} />
              <Text tone="selectInk" style={styles.fill} numberOfLines={2}>
                {t('search.ask', { q: words })}
              </Text>
            </Pressable>
          ) : undefined
        }
        renderSectionHeader={({ section }) => (
          <View style={styles.sectionHead}>
            <Text variant="headline" accessibilityRole="header" style={styles.fill} numberOfLines={lines}>
              {section.title}
            </Text>
            {section.more ? (
              <Pressable accessibilityRole="button" onPress={section.more} hitSlop={linkSlop} testID={`search-more-${section.key}`}>
                <Text variant="button" tone="link">
                  {t('search.seeAll', { count: section.total })}
                </Text>
              </Pressable>
            ) : null}
          </View>
        )}
        renderItem={({ item, index, section }) => {
          const end = index === section.data.length - 1;
          return (
            <View
              style={[styles.segment, { backgroundColor: colors.surface, borderColor: colors.line }, index === 0 && styles.segmentFirst, end && styles.segmentLast]}
              testID={`search-segment-${item.key}`}>
              <RowActions
                title={item.title}
                subtitle={item.detail}
                actions={[{ key: 'open', icon: 'forward', label: t('row.open'), onPress: item.open }, ...textActions(t, `${item.title}\n${item.detail}`)]}
                start={['copy']}
                end={['share', 'more']}
                testID={`search-hit-${item.key}`}>
                {(bind) => (
                  <Pressable
                    {...bind}
                    accessibilityRole="button"
                    onPress={item.open}
                    testID={`search-hit-${item.key}`}
                    style={({ pressed }) => [styles.hit, { backgroundColor: pressed ? colors.surface2 : colors.surface }]}>
                    {lead(item)}
                    <View style={styles.hitText}>
                      <Text variant="row" numberOfLines={lines}>
                        {item.title}
                      </Text>
                      <Text variant="footnote" tone="inkSoft" numberOfLines={lines}>
                        {item.detail}
                      </Text>
                    </View>
                  </Pressable>
                )}
              </RowActions>
              {end ? null : <View style={[styles.divider, { backgroundColor: colors.line }]} />}
            </View>
          );
        }}
        ListEmptyComponent={
          words ? (
            <StateView
              loading={loading && !shownHits}
              error={error}
              empty={shownHits ? { title: t('search.noneTitle'), body: t('search.noneBody'), icon: 'search' } : undefined}
              testID="search-results"
            />
          ) : (
            <View style={styles.idle}>
              {starred > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${tc('starredList.title')}, ${starred}`}
                  onPress={() => setInStarred(true)}
                  testID="search-starred-open"
                  style={({ pressed }) => [styles.hit, styles.card, { backgroundColor: pressed ? colors.surface2 : colors.surface, borderColor: colors.line }]}>
                  <RowIcon name="star" />
                  <View style={styles.hitText}>
                    <Text variant="row" numberOfLines={lines}>
                      {tc('starredList.title')}
                    </Text>
                  </View>
                  <Text variant="footnote" tone="inkFaint">
                    {starred}
                  </Text>
                </Pressable>
              ) : null}
              <StateView empty={{ title: t('search.hintTitle'), icon: 'search' }} testID="search-hint" />
            </View>
          )
        }
      />
      {inStarred ? (
        <StarredSheet
          onClose={() => setInStarred(false)}
          onOpen={(message) => {
            setInStarred(false);
            router.navigate({ pathname: '/', params: { channel: String(message.channelId), message: String(message.id) } });
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bar: { paddingTop: 2, paddingRight: space.md, paddingBottom: space.x6, paddingLeft: space.sm, width: '100%', maxWidth: readableWidth, alignSelf: 'center' },
  capsule: { flexDirection: 'row', alignItems: 'center', height: capsuleHeight, borderRadius: radius.pill, overflow: 'hidden' },
  capsuleButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, minHeight: 48, paddingVertical: 0 },
  inputEnd: { paddingRight: space.lg },
  filters: { paddingTop: space.lg, width: '100%', maxWidth: readableWidth, alignSelf: 'center' },
  list: { width: '100%', maxWidth: readableWidth, alignSelf: 'center', flexGrow: 1 },
  ask: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, marginTop: space.x10, marginHorizontal: space.lg, paddingHorizontal: space.lg, borderRadius: radius.pill, overflow: 'hidden' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.lg + 2, paddingTop: space.x10, paddingBottom: space.x10 },
  segment: { marginHorizontal: space.lg, borderLeftWidth: stroke.thin, borderRightWidth: stroke.thin, overflow: 'hidden' },
  segmentFirst: { borderTopWidth: stroke.thin, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  segmentLast: { borderBottomWidth: stroke.thin, borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card },
  hit: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md },
  hitText: { flex: 1, gap: space.xs },
  divider: { height: stroke.thin, marginLeft: space.md + leadSize + space.md },
  idle: { paddingTop: space.x10, paddingHorizontal: space.lg, gap: space.x10 },
  card: { borderWidth: stroke.thin, borderRadius: radius.card, overflow: 'hidden' },
});
