import { FlashList } from '@shopify/flash-list';
import { randomUUID } from 'expo-crypto';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useConnection } from '../../api/network';
import { invalidate, useResource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { useLanguage } from '../../i18n';
import { intlLocale } from '../../i18n/language';
import { EmptyPane } from '../../layout/EmptyPane';
import { Panes } from '../../layout/Panes';
import { useInRail } from '../../layout/railContext';
import { paneWidth, readableWidth, useWindowClass } from '../../layout/windowClass';
import { radius, space, useTheme } from '../../theme';
import { ActionSheet, type SheetAction } from '../../ui/ActionSheet';
import { ConnectionBanner } from '../../ui/Banner';
import { Segmented, StateView, useErrorText } from '../../ui/Blocks';
import { notify } from '../../ui/dialog';
import { Fab } from '../../ui/Fab';
import { useFabClearance } from '../../ui/fabSpace';
import { GroupRow, TileGlyph } from '../../ui/GroupRow';
import { Icon } from '../../ui/icons';
import { IconButton } from '../../ui/IconButton';
import { useBottomInset } from '../../ui/insets';
import { Pressable } from '../../ui/Pressable';
import { PushHeader } from '../../ui/PushHeader';
import { Refresh } from '../../ui/Refresh';
import { SearchField } from '../../ui/SearchField';
import { Text } from '../../ui/Text';
import { showNotice } from '../../ui/undo';
import { safeName } from '../chat/cleanup';
import { useUploadLimit } from '../chat/limits';
import { PlaceSheet } from './AccessSheet';
import { filesPath, readFiles, readFolders, spaces, uploadFile, type FileItem, type Folder, type Place, type Space } from './api';
import { folderTile, sizeText, tileOf } from './format';
import { FilePane } from './FilePane';
import { useFileMeta, useOpenFile, useSendOut } from './hooks';
import { ShareSheet } from './ShareSheet';

const settleMs = 300;
const uploadFolder = 'files-upload';
let swept = false;

export function sweepUploads() {
  if (swept) return;
  swept = true;
  try {
    const root = new Directory(Paths.cache, uploadFolder);
    if (root.exists) root.delete();
  } catch {
    return;
  }
}

type Entry = { kind: 'folder'; folder: Folder } | { kind: 'file'; file: FileItem };

export function FilesScreen({ initialQuery = '', initialSpace = 'mine', initialFolder = null }: { initialQuery?: string; initialSpace?: Space; initialFolder?: Folder | null }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { active } = useSession();
  const { language } = useLanguage();
  const errorText = useErrorText();
  const [area, setArea] = useState<Space>(initialSpace);
  const [folder, setFolder] = useState<Folder | null>(initialSpace === 'project' ? initialFolder : null);
  const [searching, setSearching] = useState(!!initialQuery);
  const [typed, setTyped] = useState(initialQuery);
  const [q, setQ] = useState(initialQuery.trim());
  const [more, setMore] = useState<{ key: string; files: FileItem[]; next: string | null } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [menu, setMenu] = useState<FileItem | null>(null);
  const [moving, setMoving] = useState<FileItem | null>(null);
  const [sharing, setSharing] = useState<FileItem | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);
  const limit = useUploadLimit(active, 'files');
  const meta = useFileMeta();
  const open = useOpenFile();
  const sendOut = useSendOut();

  useEffect(sweepUploads, []);
  useFocusEffect(
    useCallback(() => {
      if (!folder) return;
      const back = BackHandler.addEventListener('hardwareBackPress', () => {
        setFolder(null);
        return true;
      });
      return () => back.remove();
    }, [folder]),
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(typed.trim());
      setMore(null);
    }, settleMs);
    return () => clearTimeout(timer);
  }, [typed]);

  const atFolders = area === 'project' && folder === null;
  const project = area === 'project' ? (folder?.id ?? null) : null;
  const canUpload = area === 'mine' || (area === 'project' && folder !== null);
  const split = useWindowClass().windowClass === 'expanded';
  const inRail = useInRail();
  const [chosen, setChosen] = useState<{ account: string; file: FileItem } | null>(null);
  const picked = chosen && chosen.account === active?.id ? chosen.file : null;
  const setPicked = (file: FileItem) => {
    if (active) setChosen({ account: active.id, file });
  };
  const fabClearance = useFabClearance();
  const listBottom = useBottomInset(canUpload && !split ? fabClearance : space.xxl);
  const listKey = filesPath(area, project, q);
  const page = useResource(atFolders ? null : listKey, (account) => readFiles(account, area, { project, q }));
  const folders = useResource(atFolders ? `files.folders.${q}` : null, (account) => readFolders(account, q), 60_000);
  const pageKey = page.key ?? listKey;
  const extra = more?.key === pageKey ? more : null;
  const files = useMemo(() => {
    const seen = new Set<number>();
    return [...(page.data?.files ?? []), ...(extra?.files ?? [])].filter((file) => !seen.has(file.id) && !!seen.add(file.id));
  }, [page.data, extra]);
  const next = extra ? extra.next : (page.data?.next ?? null);
  const entries: Entry[] = atFolders ? (folders.data ?? []).map((one) => ({ kind: 'folder', folder: one })) : files.map((file) => ({ kind: 'file', file }));
  const shown = atFolders ? folders : page;
  const connection = useConnection({ shown: entries.length > 0, failed: shown.error !== undefined && entries.length > 0, refresh: () => void shown.refresh() });

  const loadMore = async () => {
    if (!active || atFolders || next === null || loadingMore) return;
    setLoadingMore(true);
    try {
      const answer = await readFiles(active, area, { project, q, cursor: next });
      setMore({ key: pageKey, files: [...(extra?.files ?? []), ...answer.files], next: answer.next });
    } catch {
      showNotice(t('files.moreFailed'));
    } finally {
      setLoadingMore(false);
    }
  };

  const refresh = async () => {
    setMore(null);
    await shown.refresh();
  };

  const choose = (value: Space) => {
    setArea(value);
    setFolder(null);
    setMore(null);
  };

  const upload = async (place: Place) => {
    setPlacing(false);
    if (!active || uploading) return;
    const picked = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
    if (picked.canceled || !picked.assets[0]) return;
    const asset = picked.assets[0];
    const key = randomUUID();
    const folder = new Directory(Paths.cache, uploadFolder, key);
    const drop = () => {
      for (const entry of [new File(asset.uri), folder]) {
        try {
          if (entry.exists) entry.delete();
        } catch {
          continue;
        }
      }
    };
    if (limit !== null && (asset.size ?? 0) > limit) {
      drop();
      notify(t('files.tooLarge', { size: sizeText(limit, intlLocale(language)) }));
      return;
    }
    setUploading(asset.name);
    try {
      folder.create({ intermediates: true, idempotent: true });
      const named = new File(folder, safeName(asset.name));
      new File(asset.uri).copy(named);
      await uploadFile(active, { uri: named.uri, mimeType: asset.mimeType || 'application/octet-stream' }, key, place);
      setMore(null);
      invalidate(`${active.id}:files.`);
      showNotice(t('files.uploaded', { name: asset.name }));
    } catch (error) {
      notify(errorText(error));
    } finally {
      drop();
      setUploading(null);
    }
  };

  const moved = (file: FileItem) => {
    setMoving(null);
    if (!active) return;
    setMore(null);
    invalidate(`${active.id}:files.`);
    showNotice(file.place.kind === 'mine' ? t('files.movedMine', { name: file.name }) : t('files.movedProject', { name: file.name, place: file.place.name ?? '' }));
  };

  const startUpload = () => {
    if (folder) setPlacing(true);
    else void upload({ place: 'mine' });
  };

  const actions = (file: FileItem): SheetAction[] => [
    { key: 'open', icon: 'expand', label: t('files.open'), onPress: () => void open(file) },
    { key: 'share', icon: 'share', label: t('files.shareToChat'), onPress: () => setSharing(file) },
    ...(file.canChangeAccess ? [{ key: 'access', icon: 'access' as const, label: t('files.changeAccess'), onPress: () => setMoving(file) }] : []),
    { key: 'send', icon: 'download', label: t('files.sendOut'), onPress: () => void sendOut(file) },
  ];

  const emptyTitle = atFolders ? t('files.noFolders') : q ? t('files.noMatch') : t(`files.empty.${area}`);

  const shownPick = split && picked && entries.some((entry) => entry.kind === 'file' && entry.file.id === picked.id) ? picked : null;
  const list = (
    <>
      <PushHeader
        title={folder ? folder.name : t('files.title')}
        back={!!folder || !inRail}
        onBack={folder ? () => setFolder(null) : undefined}
        actions={
          <>
            <IconButton
              icon={searching ? 'close' : 'search'}
              label={searching ? t('files.closeSearch') : t('files.search')}
              onPress={() => {
                if (searching) setTyped('');
                setSearching(!searching);
              }}
              testID="files-search-toggle"
            />
            {split && canUpload ? <IconButton icon="upload" label={t('files.upload')} onPress={startUpload} testID="files-upload" /> : null}
          </>
        }
      />
      <FlashList
        data={entries}
        extraData={shownPick?.id}
        keyExtractor={(entry) => (entry.kind === 'folder' ? `folder-${entry.folder.id}` : `file-${entry.file.id}`)}
        contentContainerStyle={{ ...styles.list, paddingBottom: listBottom }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<Refresh onRefresh={refresh} />}
        onEndReached={() => void loadMore()}
        onEndReachedThreshold={0.5}
        testID="files-list"
        ListHeaderComponent={
          <View style={styles.head}>
            <Segmented options={spaces.map((value) => ({ value, label: t(`files.space.${value}`) }))} value={area} onChange={choose} testID="files-space" />
            {searching ? <SearchField label={t('files.search')} value={typed} onChangeText={setTyped} returnKeyType="search" autoCorrect={false} autoFocus testID="files-search" /> : null}
            <Trail area={area} folder={folder} onRoot={() => setFolder(null)} />
            <ConnectionBanner notice={connection.notice} onRetry={() => void shown.refresh()} parentGap={space.md} testID="files-connection" />
            {uploading ? (
              <View style={[styles.uploading, { backgroundColor: colors.neutralBand }]} accessibilityLiveRegion="polite" testID="files-uploading">
                <Icon name="upload" size={20} color={colors.neutralInk} />
                <Text variant="footnote" style={[styles.shrink, { color: colors.neutralInk }]} numberOfLines={2}>
                  {t('files.uploading', { name: uploading })}
                </Text>
              </View>
            ) : null}
          </View>
        }
        renderItem={({ item, index }) => {
          const first = index === 0;
          const last = index === entries.length - 1;
          if (item.kind === 'folder') {
            const one = item.folder;
            return (
              <GroupRow
                first={first}
                last={last}
                lead={<TileGlyph tile={folderTile} />}
                title={one.name}
                meta={t('files.count', { count: one.fileCount })}
                onPress={() => {
                  setFolder(one);
                  setMore(null);
                }}
                testID={`files-folder-${one.id}`}
              />
            );
          }
          const file = item.file;
          return (
            <GroupRow
              first={first}
              last={last}
              lead={<TileGlyph tile={tileOf(file)} />}
              title={file.name}
              meta={[area === 'shared' ? file.createdBy?.name : '', meta(file)].filter(Boolean).join(' · ')}
              selected={split ? shownPick?.id === file.id : undefined}
              onPress={() => (split ? setPicked(file) : void open(file))}
              more={{ label: t('files.moreFor', { name: file.name }), onPress: () => setMenu(file) }}
              testID={`files-file-${file.id}`}
            />
          );
        }}
        ListFooterComponent={
          loadingMore ? (
            <Text variant="footnote" tone="inkSoft" style={styles.footer} testID="files-more">
              {t('files.loadingMore')}
            </Text>
          ) : undefined
        }
        ListEmptyComponent={
          <StateView
            offline={!connection.online && shown.data === undefined}
            loading={shown.loading && shown.data === undefined}
            error={shown.data === undefined ? shown.error : undefined}
            empty={{ title: emptyTitle, body: canUpload && !q ? t('files.emptyBody') : undefined, icon: atFolders ? 'folder' : 'file' }}
            onRetry={() => void shown.refresh()}
            testID="files"
          />
        }
      />
    </>
  );

  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="files">
      <Panes
        list={list}
        width={paneWidth.files}
        detail={
          shownPick ? (
            <FilePane key={shownPick.id} file={shownPick} onOpen={() => void open(shownPick)} onShare={() => setSharing(shownPick)} onSend={() => void sendOut(shownPick)} />
          ) : (
            <EmptyPane icon="file" text={t('files.pick')} testID="files-pick" />
          )
        }
      />
      {canUpload && !split ? <Fab icon="upload" label={t('files.upload')} onPress={startUpload} testID="files-upload" /> : null}
      {menu ? <ActionSheet title={menu.name} subtitle={meta(menu)} actions={actions(menu)} onClose={() => setMenu(null)} /> : null}
      {moving ? <PlaceSheet file={moving} onClose={() => setMoving(null)} onMoved={moved} /> : null}
      {placing && folder ? <PlaceSheet project={folder} onClose={() => setPlacing(false)} onUploadTo={(place) => void upload(place)} /> : null}
      {sharing ? (
        <ShareSheet
          file={sharing}
          onClose={() => setSharing(null)}
          onShared={(name) => {
            setSharing(null);
            showNotice(t('files.shared', { name }));
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

function Trail({ area, folder, onRoot }: { area: Space; folder: Folder | null; onRoot: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={styles.trail} testID="files-trail">
      {folder ? (
        <>
          <Pressable accessibilityRole="button" onPress={onRoot} hitSlop={{ top: 15, bottom: 15 }} testID="files-trail-root">
            <Text variant="footnote" tone="inkSoft">
              {t(`files.root.${area}`)}
            </Text>
          </Pressable>
          <Icon name="forward" size={14} color={colors.inkFaint} />
          <Text variant="footnote" numberOfLines={1} style={styles.shrink}>
            {folder.name}
          </Text>
        </>
      ) : (
        <Text variant="footnote" numberOfLines={1} style={styles.shrink}>
          {t(`files.root.${area}`)}
        </Text>
      )}
      <Icon name="sort" size={18} color={colors.inkSoft} />
      <Text variant="footnote" tone="inkSoft">
        {t('files.newest')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
  list: { paddingHorizontal: space.lg, paddingTop: space.lg, width: '100%', maxWidth: readableWidth, alignSelf: 'center' },
  head: { gap: space.md, paddingBottom: space.md },
  trail: { flexDirection: 'row', alignItems: 'center', gap: space.x6, minHeight: 18 },
  uploading: { flexDirection: 'row', alignItems: 'center', gap: space.x10, borderRadius: radius.card, paddingHorizontal: space.md, paddingVertical: space.x10 },
  footer: { textAlign: 'center', paddingVertical: space.md },
});
