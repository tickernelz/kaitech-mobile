import { useTranslation } from 'react-i18next';
import { Image, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { radius, space, stroke, useTheme } from '../../../../theme';
import { Icon } from '../../../../ui/icons';
import { Pressable } from '../../../../ui/Pressable';
import { Text } from '../../../../ui/Text';
import { reach, touchTarget } from '../../../../ui/touch';
import { captionLimit } from '../../captions';

export type CaptionFile = { uri: string; name: string; mimetype: string; caption?: string };

const tile = 72;
const removeSize = 28;

function Thumb({ file }: { file: CaptionFile }) {
  const { colors } = useTheme();
  if (file.mimetype.startsWith('image/')) return <Image source={{ uri: file.uri }} style={styles.thumb} accessibilityIgnoresInvertColors testID="caption-thumb" />;
  return (
    <View style={[styles.thumb, styles.iconThumb, { backgroundColor: colors.surface2 }]}>
      <Icon name={file.mimetype.startsWith('video/') ? 'video' : 'file'} color={colors.inkSoft} />
      <Text variant="label" tone="inkSoft" numberOfLines={1} style={styles.iconName}>
        {file.name}
      </Text>
    </View>
  );
}

export function CaptionStrip({
  files,
  selected,
  onSelect,
  onRemove,
  onCaption,
}: {
  files: CaptionFile[];
  selected: string | null;
  onSelect: (uri: string | null) => void;
  onRemove: (uri: string) => void;
  onCaption: (uri: string, caption: string) => void;
}) {
  const { t } = useTranslation('chat');
  const { colors } = useTheme();
  const open = files.find((file) => file.uri === selected) ?? null;
  return (
    <View style={styles.box} testID="caption-strip">
      <ScrollView horizontal contentContainerStyle={styles.strip} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {files.map((file, index) => {
          const active = file.uri === selected;
          return (
            <View key={file.uri} style={styles.item}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={file.caption ? t('composer.captionOf', { position: index + 1, count: files.length, name: file.name, caption: file.caption }) : t('composer.addCaption', { position: index + 1, count: files.length, name: file.name })}
                onPress={() => onSelect(active ? null : file.uri)}
                style={({ pressed }) => [styles.tile, { backgroundColor: colors.surface2, borderColor: active ? colors.primary : colors.line, opacity: pressed ? 0.8 : 1 }, active && styles.tileActive]}
                testID={`caption-tile-${index}`}>
                <Thumb file={file} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('composer.removeFile', { name: file.name })}
                hitSlop={reach(removeSize)}
                onPress={() => onRemove(file.uri)}
                style={[styles.remove, { backgroundColor: colors.surface, borderColor: colors.line }]}
                testID={`caption-remove-${index}`}>
                <Icon name="close" size={16} color={colors.ink} />
              </Pressable>
              <Text variant="label" tone={file.caption ? 'ink' : 'inkSoft'} numberOfLines={1} style={styles.under} importantForAccessibility="no">
                {file.caption || t('composer.captionShort')}
              </Text>
            </View>
          );
        })}
      </ScrollView>
      {open ? (
        <View style={[styles.field, { backgroundColor: colors.surface, borderColor: colors.primary }]} testID="caption-field">
          <TextInput
            key={open.uri}
            autoFocus
            value={open.caption ?? ''}
            onChangeText={(text) => onCaption(open.uri, text)}
            placeholder={t('composer.captionFor', { name: open.name })}
            placeholderTextColor={colors.inkSoft}
            accessibilityLabel={t('composer.captionFor', { name: open.name })}
            maxLength={captionLimit}
            multiline
            disableFullscreenUI
            style={[styles.input, { color: colors.ink }]}
            testID="caption-input"
          />
          <Pressable accessibilityRole="button" accessibilityLabel={t('composer.captionDone')} onPress={() => onSelect(null)} style={styles.done} testID="caption-done">
            <Icon name="check" color={colors.primary} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.sm },
  strip: { gap: space.sm, paddingTop: space.xs, paddingRight: space.xs },
  item: { width: tile, gap: space.xs },
  tile: { width: tile, height: tile, borderRadius: radius.md, borderWidth: stroke.thin, overflow: 'hidden' },
  tileActive: { borderWidth: 2 },
  thumb: { width: '100%', height: '100%' },
  iconThumb: { alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: space.xs },
  iconName: { maxWidth: '100%' },
  remove: { position: 'absolute', top: -space.xs, right: -space.xs, width: removeSize, height: removeSize, borderRadius: removeSize / 2, borderWidth: stroke.thin, alignItems: 'center', justifyContent: 'center' },
  under: { width: tile, textAlign: 'center' },
  field: { flexDirection: 'row', alignItems: 'flex-end', borderRadius: radius.md, borderWidth: stroke.thin, paddingLeft: space.md, minHeight: touchTarget },
  input: { flex: 1, fontSize: 16, lineHeight: 22, maxHeight: 88, paddingVertical: (touchTarget - 22) / 2 },
  done: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center' },
});
