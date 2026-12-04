import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { radius, space, stroke, useTheme } from '../../theme';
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
  byline?: { initials: string; text: string };
  body: string;
  note?: DocumentNote;
  footer?: ReactNode;
  testID?: string;
}) {
  const { colors } = useTheme();
  const notePaint = note ? { warn: [colors.warnBand, 'warnInk'], ok: [colors.okBand, 'okInk'], info: [colors.infoBand, 'infoInk'] }[note.tone] : null;
  return (
    <View style={styles.fill} testID={testID}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text variant="hero" accessibilityRole="header" selectable>
          {title}
        </Text>
        {byline ? (
          <View style={styles.byline}>
            <View style={[styles.avatar, { backgroundColor: colors.select }]}>
              <Text variant="label" tone="selectInk">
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
          <View style={[styles.note, { backgroundColor: notePaint[0] as string }]}>
            <Text variant="callout" tone={notePaint[1] as 'warnInk'}>
              {note.text}
            </Text>
          </View>
        ) : null}
      </ScrollView>
      {footer ? <View style={[styles.footer, { backgroundColor: colors.surface, borderColor: colors.line }]}>{footer}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: space.lg, gap: space.lg, width: '100%', maxWidth: 720, alignSelf: 'center' },
  byline: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  avatar: { width: 24, height: 24, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  note: { borderRadius: radius.card, paddingHorizontal: space.lg, paddingVertical: space.md },
  footer: { flexDirection: 'row', gap: space.md, paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.md, borderTopWidth: stroke.thin },
});
