import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Overlay } from './Overlay';
import { Pressable } from './Pressable';
import { radius, space, useTheme } from '../theme';
import type { IconName } from './icons';
import { IconButton } from './IconButton';
import { NativeSheet, useSheetPresentation } from './NativeSheet';
import { SheetItem } from './Sheet';
import { Text } from './Text';
import { useBottomInset } from './insets';

export type SheetAction = {
  key: string;
  icon: IconName;
  label: string;
  short?: string;
  onPress?: () => void;
  tone?: 'danger';
  choices?: SheetAction[];
};

export function ActionSheet({
  title,
  subtitle,
  actions,
  initial,
  onClose,
}: {
  title: string;
  subtitle?: string;
  actions: SheetAction[];
  initial?: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const bottomInset = useBottomInset(space.lg);
  const [page, setPage] = useState<SheetAction | null>(() => actions.find((action) => action.key === initial && action.choices) ?? null);
  const sheet = useSheetPresentation(onClose);
  const shown = page?.choices ?? actions;
  const choose = (action: SheetAction) => {
    if (action.choices) {
      setPage(action);
      return;
    }
    sheet.close(() => {
      action.onPress?.();
      onClose();
    });
  };
  const content = (
    <>
      <View style={styles.head}>
        {page ? <IconButton icon="back" label={t('row.back')} onPress={() => setPage(null)} testID="row-sheet-back" /> : null}
        <View style={styles.flex}>
          <Text variant="title" accessibilityRole="header" numberOfLines={2}>
            {page ? page.label : title}
          </Text>
          {!page && subtitle ? (
            <Text variant="footnote" tone="inkSoft" numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>
      {shown.map((action) => (
        <SheetItem
          key={action.key}
          icon={action.icon}
          label={action.label}
          danger={action.tone === 'danger'}
          next={!!action.choices}
          onPress={() => choose(action)}
          testID={`row-action-${action.key}`}
        />
      ))}
    </>
  );
  if (sheet.native) {
    return (
      <NativeSheet presentation={sheet.presentation} testID="row-sheet">
        <View style={styles.native}>{content}</View>
      </NativeSheet>
    );
  }
  return (
    <Overlay visible transparent animationType="fade" onRequestClose={page ? () => setPage(null) : onClose} supportedOrientations={['portrait', 'landscape']}>
      <Pressable style={[styles.scrim, { backgroundColor: colors.scrim }]} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('row.close')}>
        <Pressable
          style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: bottomInset }]}
          onPress={() => undefined}
          accessibilityViewIsModal
          testID="row-sheet">
          {content}
        </Pressable>
      </Pressable>
    </Overlay>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrim: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 560, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, paddingTop: space.lg, paddingHorizontal: space.lg, gap: space.xs },
  native: { paddingHorizontal: space.lg, gap: space.xs },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.sm, paddingBottom: space.sm, minHeight: 44 },
});
