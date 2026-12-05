import { Image as ExpoImage } from 'expo-image';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Linking, StyleSheet, View, useWindowDimensions } from 'react-native';
import { readableWidth } from '../../../../layout/windowClass';
import { radius, space, stroke, useTheme } from '../../../../theme';
import { StateView } from '../../../../ui/Blocks';
import { Button } from '../../../../ui/Button';
import { ChipRow, FilterChip } from '../../../../ui/Chips';
import { Icon, type IconName } from '../../../../ui/icons';
import { Pressable } from '../../../../ui/Pressable';
import { Divider } from '../../../../ui/List';
import { RowIcon } from '../../../../ui/RowIcon';
import { Text } from '../../../../ui/Text';
import { touchTarget } from '../../../../ui/touch';
import { getChat } from '../../chat';
import { byMonth, drawable, fetchMedia, mediaKinds, mediaPage, type LinkItem, type MediaItem, type MediaKindTab, type MediaPage } from '../../chatInfo';
import { mediaKind } from '../../media/kind';
import type { Failure } from '../../messageActions';
import type { Attachment } from '../../types';
import { failureText } from '../actions/failure';
import { FormatMark } from '../media/FileThumb';
import { GalleryContext, useOpenMedia } from '../media/gallery';
import { useCookie } from '../useCookie';

type Loaded = { page: MediaPage; busy: boolean; failure: Failure | null };

const emptyIcons: Record<MediaKindTab, IconName> = { media: 'image', docs: 'file', links: 'link', audio: 'audioFile' };

export function asAttachment(item: MediaItem): Attachment {
  return { id: item.attachmentId, name: item.name, mimetype: item.mimetype, size: item.size, voice: false, accessToken: null, checksum: null, url: null };
}

export function MediaTab({ channelId, counts }: { channelId: number; counts: Record<MediaKindTab, number> }) {
  const { t, i18n } = useTranslation('chat');
  const { colors } = useTheme();
  const [kind, setKind] = useState<MediaKindTab>('media');
  const [loaded, setLoaded] = useState<Partial<Record<MediaKindTab, Loaded>>>({});
  const current = loaded[kind];

  const load = useCallback(
    (which: MediaKindTab, offset: number) =>
      fetchMedia(channelId, which, offset).then((answer) =>
        setLoaded((before) => {
          const prior = before[which];
          if (!answer.ok) return { ...before, [which]: { page: prior?.page ?? { total: 0, items: [], links: [] }, busy: false, failure: answer } };
          const page = offset && prior ? { total: answer.value.total, items: [...prior.page.items, ...answer.value.items], links: [...prior.page.links, ...answer.value.links] } : answer.value;
          return { ...before, [which]: { page, busy: false, failure: null } };
        }),
      ),
    [channelId],
  );

  useEffect(() => {
    void load('media', 0);
  }, [load]);

  const choose = (next: MediaKindTab) => {
    setKind(next);
    if (!loaded[next]) {
      setLoaded((before) => ({ ...before, [next]: { page: { total: 0, items: [], links: [] }, busy: true, failure: null } }));
      void load(next, 0);
    }
  };
  const more = () => {
    if (!current) return;
    setLoaded((before) => ({ ...before, [kind]: { ...current, busy: true } }));
    void load(kind, current.page.items.length + current.page.links.length);
  };

  const shown = current ? current.page.items.length + current.page.links.length : 0;
  const left = current ? current.page.total - shown : 0;
  const month = (key: string) => (key ? new Date(key + '-01T00:00:00Z').toLocaleDateString(i18n.language, { month: 'long', year: 'numeric', timeZone: 'UTC' }) : '');

  return (
    <View testID="chat-info-media">
      <View style={styles.chips}>
        <ChipRow inset={space.lg} role="radiogroup" testID="chat-info-media-chips">
          {mediaKinds.map((item) => {
            const on = item === kind;
            return (
              <FilterChip
                key={item}
                role="radio"
                selected={on}
                label={t(`info.mediaTab.kind.${item}`)}
                accessibilityLabel={t('info.mediaTab.chipLabel', { kind: t(`info.mediaTab.kind.${item}`), count: counts[item] })}
                onPress={() => choose(item)}
                testID={'chat-info-media-chip-' + item}>
                <Text variant="button" tone={on ? 'selectInk' : 'inkFaint'}>
                  {counts[item]}
                </Text>
              </FilterChip>
            );
          })}
        </ChipRow>
      </View>
      {current?.failure ? (
        <View style={[styles.problem, { backgroundColor: colors.dangerBand }]} accessibilityRole="alert">
          <Text variant="callout" tone="dangerInk">
            {failureText(t, current.failure)}
          </Text>
          <Button label={t('info.retry')} kind="secondary" onPress={() => { setLoaded((before) => ({ ...before, [kind]: { ...current, busy: true, failure: null } })); void load(kind, 0); }} testID="chat-info-media-retry" />
        </View>
      ) : current && !current.busy && !shown ? (
        <StateView empty={{ title: t(`info.mediaTab.emptyTitle.${kind}`), body: t(`info.mediaTab.emptyBody.${kind}`), icon: emptyIcons[kind] }} testID="chat-info-media" />
      ) : current ? (
        kind === 'links' ? (
          byMonth(current.page.links).map((group) => (
            <View key={group.key}>
              <Text variant="callout" tone="inkSoft" accessibilityRole="header" style={styles.month}>
                {month(group.key)}
              </Text>
              <View style={[styles.list, { backgroundColor: colors.surface, borderColor: colors.line }]}>
                {group.rows.map((item, index) => <LinkRows key={item.messageId} item={item} first={!index} />)}
              </View>
            </View>
          ))
        ) : (
          byMonth(current.page.items).map((group) => (
            <View key={group.key}>
              <Text variant="callout" tone="inkSoft" accessibilityRole="header" style={styles.month}>
                {month(group.key)}
              </Text>
              {kind === 'media' ? (
                <Grid items={group.rows} all={current.page.items} />
              ) : (
                <View style={[styles.list, { backgroundColor: colors.surface, borderColor: colors.line }]}>
                  {group.rows.map((item, index) => (
                    <View key={item.attachmentId}>
                      {index ? <Divider inset={tileInset} /> : null}
                      <FileRow item={item} all={current.page.items} />
                    </View>
                  ))}
                </View>
              )}
            </View>
          ))
        )
      ) : null}
      {!current || current.busy ? (
        <ActivityIndicator color={colors.primary} style={styles.pad} accessibilityLabel={t('info.mediaTab.loading')} testID="chat-info-media-loading" />
      ) : left > 0 ? (
        <Pressable accessibilityRole="button" onPress={more} style={styles.more} testID="chat-info-media-more">
          <Text variant="headline" tone="link">
            {t('info.showMore', { count: Math.min(left, mediaPage), total: left })}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const gridGap = space.xs / 4;
const tileInset = space.md + 40 + space.md;

function tileSide(width: number): number {
  return Math.floor((width - gridGap * 4) / 3);
}

function Grid({ items, all }: { items: MediaItem[]; all: MediaItem[] }) {
  const { width } = useWindowDimensions();
  const [laidOut, setLaidOut] = useState<number | null>(null);
  const side = tileSide(laidOut ?? Math.min(width, readableWidth));
  const gallery = useCallback(() => all.map(asAttachment), [all]);
  return (
    <GalleryContext.Provider value={gallery}>
      <View style={styles.grid} onLayout={(event) => setLaidOut(event.nativeEvent.layout.width)}>
        {items.map((item) => (
          <Tile key={item.attachmentId} item={item} side={side} />
        ))}
      </View>
    </GalleryContext.Provider>
  );
}

function Tile({ item, side }: { item: MediaItem; side: number }) {
  const { t } = useTranslation('chat');
  const { colors } = useTheme();
  const cookie = useCookie();
  const open = useOpenMedia();
  const [failed, setFailed] = useState(false);
  const origin = getChat().origin;
  const video = mediaKind(item) === 'video';
  const size = Math.round(side * 2);
  const uri = video ? origin + '/web/image/ir.attachment/' + item.attachmentId + '/thumbnail/' + size + 'x' + size + '?crop=1' : origin + '/web/image/' + item.attachmentId + '/' + size + 'x' + size + '?crop=1';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(video ? 'info.mediaTab.video' : 'info.mediaTab.photo', { name: item.name, author: item.author ?? '' })}
      onPress={() => open(asAttachment(item), origin, [])}
      style={{ width: side, height: side, backgroundColor: colors.surface2 }}
      testID={'chat-info-media-tile-' + item.attachmentId}>
      {failed || !cookie || !drawable(item) ? (
        <FormatMark name={item.name} mimetype={item.mimetype} size="tile" />
      ) : (
        <ExpoImage source={{ uri, headers: cookie }} contentFit="cover" style={StyleSheet.absoluteFill} recyclingKey={String(item.attachmentId)} onError={() => setFailed(true)} accessible={false} />
      )}
      {video ? (
        <View style={[styles.play, { backgroundColor: colors.stageRaised }]}>
          <Icon name="play" variant="fill" size={16} color={colors.onStage} />
        </View>
      ) : null}
    </Pressable>
  );
}

function sizeText(t: ReturnType<typeof useTranslation<'chat'>>['t'], bytes: number): string {
  return bytes >= 1048576 ? t('size.mb', { value: (bytes / 1048576).toFixed(1) }) : t('size.kb', { value: Math.max(1, Math.round(bytes / 1024)) });
}

function FileRow({ item, all }: { item: MediaItem; all: MediaItem[] }) {
  const { t, i18n } = useTranslation('chat');
  const { colors } = useTheme();
  const open = useOpenMedia();
  const origin = getChat().origin;
  const day = item.date ? new Date(item.date).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short' }) : '';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('thread.openFile', { name: item.name })}
      onPress={() => open(asAttachment(item), origin, all.map(asAttachment))}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surface2 }]}
      testID={'chat-info-media-file-' + item.attachmentId}>
      <View style={styles.mark}>
        <FormatMark name={item.name} mimetype={item.mimetype} size="row" />
      </View>
      <View style={styles.flex}>
        <Text variant="row" numberOfLines={1}>
          {item.name}
        </Text>
        <Text variant="footnote" tone="inkSoft" numberOfLines={1}>
          {[sizeText(t, item.size), item.author, day].filter(Boolean).join(' · ')}
        </Text>
      </View>
    </Pressable>
  );
}

function host(url: string): string {
  const found = /^https?:\/\/([^/?#]+)/i.exec(url);
  return found ? found[1].replace(/^www\./, '') : url;
}

function LinkRows({ item, first }: { item: LinkItem; first: boolean }) {
  const { i18n } = useTranslation('chat');
  const { colors } = useTheme();
  const day = item.date ? new Date(item.date).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short' }) : '';
  return (
    <>
      {item.urls.map((url, index) => (
        <View key={url}>
          {first && !index ? null : <Divider inset={tileInset} />}
          <Pressable accessibilityRole="link" accessibilityLabel={url} onPress={() => void Linking.openURL(url)} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surface2 }]} testID={'chat-info-media-link-' + item.messageId}>
            <RowIcon name="link" tone="neutral" />
            <View style={styles.flex}>
              <Text variant="row" numberOfLines={1}>
                {host(url)}
              </Text>
              <Text variant="footnote" tone="link" numberOfLines={1}>
                {url}
              </Text>
              <Text variant="footnote" tone="inkSoft" numberOfLines={1}>
                {[item.author, day].filter(Boolean).join(' · ')}
              </Text>
            </View>
          </Pressable>
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  chips: { paddingHorizontal: space.lg, paddingVertical: space.sm },
  month: { paddingHorizontal: space.lg + 2, paddingTop: space.md, paddingBottom: space.sm },
  list: { marginHorizontal: space.lg, borderRadius: radius.card, borderWidth: stroke.thin, overflow: 'hidden' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: gridGap, paddingHorizontal: gridGap },
  play: { position: 'absolute', left: space.xs, bottom: space.xs, width: 24, height: 24, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64, padding: space.md },
  mark: { width: 40, height: 40, borderRadius: radius.md, overflow: 'hidden' },
  problem: { margin: space.lg, padding: space.lg, borderRadius: radius.card, gap: space.md },
  pad: { padding: space.lg },
  more: { minHeight: touchTarget, alignItems: 'center', justifyContent: 'center' },
});
