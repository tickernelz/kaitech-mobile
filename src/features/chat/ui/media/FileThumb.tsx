import { Image as ExpoImage } from 'expo-image';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { radius, space, useTheme } from '../../../../theme';
import type { ColorName } from '../../../../theme/tokens';
import { Icon, type IconName } from '../../../../ui/icons';
import { Text } from '../../../../ui/Text';
import { localFile, stagedFrame } from '../../files';
import { extensionOf, fileFamily, mediaKind, type FileFamily } from '../../media/kind';

export const fileLooks: Record<FileFamily, { icon: IconName; band: ColorName; ink: ColorName }> = {
  pdf: { icon: 'doc', band: 'dangerBand', ink: 'dangerInk' },
  doc: { icon: 'doc', band: 'infoBand', ink: 'infoInk' },
  sheet: { icon: 'table', band: 'okBand', ink: 'okInk' },
  slides: { icon: 'slides', band: 'warnBand', ink: 'warnInk' },
  archive: { icon: 'zip', band: 'select', ink: 'selectInk' },
  text: { icon: 'doc', band: 'surface2', ink: 'inkSoft' },
  audio: { icon: 'speaker', band: 'select', ink: 'selectInk' },
  image: { icon: 'image', band: 'select', ink: 'selectInk' },
  video: { icon: 'video', band: 'select', ink: 'selectInk' },
  other: { icon: 'file', band: 'surface2', ink: 'inkSoft' },
};

export type ThumbSize = 'tile' | 'row' | 'chip';

export function FormatMark({ name, mimetype, size, note }: { name: string; mimetype: string; size: ThumbSize; note?: string }) {
  const { colors } = useTheme();
  const look = fileLooks[fileFamily(name, mimetype)];
  const ink = colors[look.ink];
  const extension = extensionOf(name);
  return (
    <View style={[styles.fill, size === 'tile' ? styles.mark : styles.center, { backgroundColor: colors[look.band] }]} testID="format-mark">
      <Icon name={look.icon} size={size === 'chip' ? 16 : size === 'row' ? 20 : 24} color={ink} />
      {size !== 'chip' && extension ? (
        <Text variant="label" numberOfLines={1} style={[styles.extension, { color: ink }]} testID="format-extension">
          {extension}
        </Text>
      ) : null}
      {size === 'tile' ? (
        <Text variant="label" numberOfLines={1} style={[styles.name, { color: ink }]} testID="format-name">
          {name}
        </Text>
      ) : null}
      {note ? (
        <Text variant="footnote" numberOfLines={2} style={[styles.note, { color: ink }]}>
          {note}
        </Text>
      ) : null}
    </View>
  );
}

function useFrame(uri: string | null) {
  const [frame, setFrame] = useState<{ for: string | null; uri: string | null }>({ for: null, uri: null });
  useEffect(() => {
    if (!uri) return;
    let live = true;
    void stagedFrame(uri).then((found) => {
      if (live) setFrame({ for: uri, uri: found });
    });
    return () => {
      live = false;
    };
  }, [uri]);
  return { waiting: uri !== null && frame.for !== uri, uri: frame.for === uri ? frame.uri : null };
}

function resolved(uri: string): string | null {
  try {
    return localFile(uri).uri;
  } catch {
    return null;
  }
}

export function LocalThumb({ uri, name, mimetype, size }: { uri: string; name: string; mimetype: string; size: ThumbSize }) {
  const { t } = useTranslation('chat');
  const { colors } = useTheme();
  const kind = mediaKind({ name, mimetype });
  const frame = useFrame(kind === 'video' ? uri : null);
  const [shown, setShown] = useState<{ for: string; state: 'loaded' | 'failed' } | null>(null);
  const state = shown?.for === uri ? shown.state : 'loading';
  const source = kind === 'image' ? resolved(uri) : frame.uri;
  if (frame.waiting) return <Waiting label={t('media.preparing', { name })} />;
  if (!source || state === 'failed') return <FormatMark name={name} mimetype={mimetype} size={size} />;
  return (
    <View style={[styles.fill, { backgroundColor: colors.surface2 }]}>
      {state === 'loading' ? <Waiting label={t('media.preparing', { name })} /> : null}
      <ExpoImage
        source={{ uri: source }}
        contentFit="cover"
        style={StyleSheet.absoluteFill}
        accessible={false}
        onLoad={() => setShown({ for: uri, state: 'loaded' })}
        onError={() => setShown({ for: uri, state: 'failed' })}
        testID="local-thumb-image"
      />
      {kind === 'video' && size !== 'chip' ? (
        <View style={[styles.play, { backgroundColor: colors.stageRaised }]}>
          <Icon name="play" variant="fill" size={16} color={colors.onStage} />
        </View>
      ) : null}
    </View>
  );
}

function Waiting({ label }: { label: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.fill, styles.center, { backgroundColor: colors.surface2 }]} accessible accessibilityRole="progressbar" accessibilityLabel={label} testID="thumb-loading">
      <ActivityIndicator size="small" color={colors.inkSoft} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center' },
  mark: { alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: space.xs },
  extension: { fontWeight: '700', letterSpacing: 0.5 },
  name: { maxWidth: '100%', fontWeight: '400' },
  note: { textAlign: 'center', marginTop: space.xs },
  play: { position: 'absolute', right: space.xs, bottom: space.xs, width: 24, height: 24, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
