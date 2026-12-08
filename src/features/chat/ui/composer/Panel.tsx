import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Animated, { withTiming } from 'react-native-reanimated';
import { radius, space, stroke, useTheme } from '../../../../theme';
import { duration, useMotion } from '../../../../theme/motion';
import { Icon, type IconName } from '../../../../ui/icons';
import { Pressable } from '../../../../ui/Pressable';
import { useBottomInset } from '../../../../ui/insets';
import { stickerShelf, type StickerShelf } from '../../composerExtras';
import type { Result } from '../../messageActions';
import type { GifMedia, Sticker } from '../../types';
import { EmojiTab } from './panel/EmojiTab';
import { GifTab } from './panel/GifTab';
import { StickerTab } from './panel/StickerTab';
import { lastPanelTab, panelTabs, rememberPanelTab, handleOutcome, type PanelTab } from './panel/logic';
import { PanelShown } from './panel/paging';
import { touchTarget, reach } from '../../../../ui/touch';

const tabIcons: Record<PanelTab, IconName> = { emoji: 'emoji', sticker: 'sticker', gif: 'gif' };
function tabEnter() {
  'worklet';
  return {
    initialValues: { opacity: 0, transform: [{ translateX: 8 }] },
    animations: { opacity: withTiming(1, { duration: duration.quick }), transform: [{ translateX: withTiming(0, { duration: duration.quick }) }] },
  };
}

export function ComposerPanel({
  shown,
  origin,
  full,
  searching,
  onEmoji,
  onBackspace,
  onSticker,
  onGif,
  onSearching,
  onSize,
}: {
  shown: boolean;
  origin: string;
  full: boolean;
  searching: boolean;
  onEmoji: (emoji: string) => void;
  onBackspace: () => void;
  onSticker: (sticker: Sticker) => void;
  onGif: (gif: GifMedia) => void;
  onSearching: (searching: boolean) => void;
  onSize: (next: 'full' | 'half' | 'close') => void;
}) {
  const { t } = useTranslation('chat');
  const { colors } = useTheme();
  const enterTab = useMotion(tabEnter);
  const [tab, setTab] = useState<PanelTab>(lastPanelTab);
  const [gifQuery, setGifQuery] = useState('');
  const [shelf, setShelf] = useState<Result<StickerShelf> | null>(null);
  const [shelfVersion, setShelfVersion] = useState(0);
  useEffect(() => {
    let live = true;
    void stickerShelf().then((result) => {
      if (live) setShelf((current) => (JSON.stringify(current) === JSON.stringify(result) ? current : result));
    });
    return () => {
      live = false;
    };
  }, [shelfVersion]);
  const [seenShown, setSeenShown] = useState(shown);
  if (shown !== seenShown) {
    setSeenShown(shown);
    if (shown) setShelfVersion((value) => value + 1);
    else setGifQuery('');
  }
  const choose = useCallback((next: PanelTab) => {
    setTab(next);
    rememberPanelTab(next);
  }, []);
  const [drag, setDrag] = useState<{ y: number; at: number } | null>(null);
  const release = (y: number) => {
    if (!drag) return;
    const dy = y - drag.y;
    const vy = dy / Math.max(1, Date.now() - drag.at);
    setDrag(null);
    const outcome = Math.abs(dy) < 4 ? (full ? 'half' : 'full') : handleOutcome(dy, vy, full);
    if (outcome !== 'stay') onSize(outcome);
  };
  const handle = {
    onStartShouldSetResponder: () => true,
    onResponderGrant: (event: GestureResponderEvent) => setDrag({ y: event.nativeEvent.pageY, at: Date.now() }),
    onResponderRelease: (event: GestureResponderEvent) => release(event.nativeEvent.pageY),
    onResponderTerminate: () => setDrag(null),
  };
  const stickers = shelf?.ok ? shelf.value.packs.flatMap((pack) => pack.stickers) : [];
  const bottom = useBottomInset(space.sm);
  return (
    <PanelShown.Provider value={shown}>
    <View style={[styles.panel, { backgroundColor: colors.canvas, borderTopColor: colors.line }]} testID="composer-panel">
      {searching ? null : (
        <View
          {...handle}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={t('panel.handle')}
          accessibilityValue={{ text: full ? t('panel.full') : t('panel.half') }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(event) => onSize(event.nativeEvent.actionName === 'increment' ? 'full' : full ? 'half' : 'close')}
          style={styles.handleArea}
          testID="panel-handle">
          <View style={[styles.handle, { backgroundColor: colors.lineStrong }]} />
        </View>
      )}
      <Animated.View key={tab} entering={enterTab} style={styles.content}>
        {tab === 'emoji' ? (
          <EmojiTab
            onPick={onEmoji}
            onBackspace={onBackspace}
            onSearching={onSearching}
            stickers={stickers}
            origin={origin}
            onSticker={onSticker}
            onSearchGif={(query) => {
              setGifQuery(query);
              choose('gif');
            }}
          />
        ) : !shown ? null : tab === 'sticker' ? (
          <StickerTab shelf={shelf} origin={origin} onPick={onSticker} onSearching={onSearching} onShelfChanged={() => setShelfVersion((value) => value + 1)} />
        ) : (
          <GifTab initialQuery={gifQuery} onPick={onGif} onSearching={onSearching} />
        )}
      </Animated.View>
      {searching ? null : (
        <View style={[styles.tabs, { borderTopColor: colors.line, paddingBottom: bottom }]} accessibilityRole="tablist" testID="panel-tabs">
          {panelTabs.map((key) => {
            const selected = key === tab;
            return (
              <Pressable
                key={key}
                accessibilityRole="tab"
                accessibilityLabel={t(`panel.${key}`)}
                accessibilityState={{ selected }}
                onPress={() => choose(key)}
                hitSlop={reach(tabHeight, tabWidth, touchTarget)}
                style={[styles.tab, selected && { backgroundColor: colors.select }]}
                testID={`panel-tab-${key}`}>
                <Icon name={tabIcons[key]} variant={selected ? 'fill' : 'line'} color={selected ? colors.selectInk : colors.inkSoft} />
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
    </PanelShown.Provider>
  );
}

const tabWidth = 64;
const tabHeight = 40;

const styles = StyleSheet.create({
  panel: { flex: 1, borderTopWidth: stroke.thin },
  handleArea: { height: 16, alignItems: 'center', justifyContent: 'center' },
  handle: { width: 32, height: 4, borderRadius: radius.pill },
  content: { flex: 1, paddingHorizontal: space.sm, gap: space.xs },
  tabs: { flexDirection: 'row', justifyContent: 'center', gap: space.lg, borderTopWidth: stroke.hairline, paddingTop: space.xs },
  tab: { minWidth: tabWidth, height: tabHeight, borderRadius: tabHeight / 2, alignItems: 'center', justifyContent: 'center' },
});
