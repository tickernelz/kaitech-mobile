import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useLanguage } from '../../i18n';
import { intlLocale } from '../../i18n/language';
import { radius, space, stroke, useTheme } from '../../theme';
import { IconButton } from '../../ui/IconButton';
import { Pressable } from '../../ui/Pressable';
import { PushHeader } from '../../ui/PushHeader';
import { Text } from '../../ui/Text';
import type { FileItem } from './api';
import { sizeText } from './format';

const pageLines = Array.from({ length: 9 }, (_, index) => index);

export function FilePane({ file, onOpen, onShare, onSend }: { file: FileItem; onOpen: () => void; onShare: () => void; onSend: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { language } = useLanguage();
  const place = file.place.kind === 'mine' ? t('files.root.mine') : (file.place.name ?? file.project?.name ?? '');
  const facts: [string, string, string][] = [
    ['size', t('files.fact.size'), sizeText(file.size, intlLocale(language))],
    ['place', t('files.fact.place'), place],
    ['by', t('files.fact.by'), file.createdBy?.name ?? ''],
  ];
  const shown = facts.filter(([, , value]) => value);
  return (
    <View style={[styles.fill, { backgroundColor: colors.canvas }]} testID="files-pane">
      <PushHeader
        title={t('files.preview')}
        back={false}
        actions={
          <>
            <IconButton icon="share" label={t('files.shareToChat')} onPress={onShare} testID="files-pane-share" />
            <IconButton icon="download" label={t('files.sendOut')} onPress={onSend} testID="files-pane-send" />
          </>
        }
      />
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.centre}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('files.openFile', { name: file.name })}
            onPress={onOpen}
            style={({ pressed }) => [styles.page, { backgroundColor: pressed ? colors.surface2 : colors.surface, borderColor: colors.line }]}
            testID="files-pane-open">
            {pageLines.map((line) => (
              <View key={line} style={[styles.line, { backgroundColor: colors.surface2 }]} />
            ))}
          </Pressable>
        </View>
        <Text variant="headline" accessibilityRole="header" selectable>
          {file.name}
        </Text>
        <View style={[styles.group, { backgroundColor: colors.surface, borderColor: colors.line }]} testID="files-pane-facts">
          {shown.map(([key, label, value], index) => (
            <View key={key}>
              {index ? <View style={[styles.rule, { backgroundColor: colors.line }]} /> : null}
              <View style={styles.fact}>
                <Text variant="callout" tone="inkSoft">
                  {label}
                </Text>
                <Text variant="button" style={styles.value} numberOfLines={2}>
                  {value}
                </Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  body: { padding: space.x20, gap: space.md },
  centre: { alignItems: 'center' },
  page: { width: 250, height: 340, gap: space.x14, padding: space.xl, borderWidth: stroke.thin, borderRadius: radius.sm },
  line: { height: 10, borderRadius: 3 },
  group: { borderWidth: stroke.thin, borderRadius: radius.card },
  rule: { height: stroke.thin, marginLeft: space.x14 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.x10, paddingHorizontal: space.x14, minHeight: 42 },
  value: { flex: 1, textAlign: 'right' },
});
