import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { avatarTint, radius, space, stroke, useTheme } from '../../theme';
import { Icon } from '../../ui/icons';
import { Text } from '../../ui/Text';
import { sourceBlocks } from '../chat/markdown';
import { RichText } from '../chat/ui/RichText';

export type DocumentNote = { tone: 'warn' | 'ok' | 'info'; text: string };

export function DocumentReader({
  title,
  byline,
  body,
  note,
  footer,
  testID,
}: {
  title: string;
  byline?: { initials: string; text: string; seed: number };
  body: string;
  note?: DocumentNote;
  footer?: ReactNode;
  testID?: string;
}) {
  const { colors } = useTheme();
  const notePaint = note ? ({ warn: ['warnBand', 'warnInk'], ok: ['okBand', 'okInk'], info: ['infoBand', 'infoInk'] } as const)[note.tone] : null;
  const tint = byline ? avatarTint(byline.seed, colors) : null;
  return (
    <View style={styles.fill} testID={testID}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text variant="hero" accessibilityRole="header" selectable>
          {title}
        </Text>
        {byline ? (
          <View style={styles.byline}>
            <View style={[styles.avatar, { backgroundColor: tint?.fill }]} testID={testID ? `${testID}-avatar` : undefined}>
              <Text variant="label" style={{ color: tint?.ink }}>
                {byline.initials}
              </Text>
            </View>
            <Text variant="footnote" tone="inkSoft" style={styles.fill}>
              {byline.text}
            </Text>
          </View>
        ) : null}
        <RichText blocks={sourceBlocks(body, true)} selectable />
        {note && notePaint ? (
          <View style={[styles.note, { backgroundColor: colors[notePaint[0]] }]} testID={testID ? `${testID}-note` : undefined}>
            <Icon name="info" size={18} color={colors[notePaint[1]]} />
            <Text variant="footnote" tone={notePaint[1]} style={styles.fill}>
              {note.text}
            </Text>
          </View>
        ) : null}
      </ScrollView>
      {footer ? <View style={[styles.footer, { backgroundColor: colors.surface, borderColor: colors.line }]} testID={testID ? `${testID}-footer` : undefined}>{footer}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.md, gap: space.md, width: '100%', maxWidth: 720, alignSelf: 'center' },
  byline: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  avatar: { width: 24, height: 24, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, borderRadius: radius.card, paddingHorizontal: space.md, paddingVertical: space.x10 },
  footer: { flexDirection: 'row', gap: space.x10, paddingHorizontal: space.lg, paddingVertical: space.x10, borderTopWidth: stroke.thin },
});
