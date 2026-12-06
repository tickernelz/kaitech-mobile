import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import { Overlay } from './Overlay';
import { Pressable } from './Pressable';
import { radius, space, useTheme } from '../theme';
import type { IconName } from './icons';
import { SheetHandle, SheetHead, SheetItem, sheetTop } from './Sheet';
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
  const shown = page?.choices ?? actions;
  const choose = (action: SheetAction) => {
    if (action.choices) {
      setPage(action);
      return;
    }
    action.onPress?.();
    onClose();
  };
  const content = (
    <>
      <SheetHandle gap={space.xs} testID="row-sheet-handle" />
      <SheetHead
        title={page ? page.label : title}
        detail={!page ? subtitle : undefined}
        onBack={page ? () => setPage(null) : undefined}
        onClose={onClose}
        titleLines={2}
        backTestID="row-sheet-back"
        closeTestID="row-sheet-close"
        titleTestID="row-sheet-title"
      />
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
  return (
    <Overlay visible transparent animationType="fade" onRequestClose={page ? () => setPage(null) : onClose} supportedOrientations={['portrait', 'landscape']}>
      <Pressable style={[styles.scrim, { backgroundColor: colors.scrim }]} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('row.close')}>
        <Pressable
          style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: bottomInset }]}
          onPress={() => undefined}
          accessible={false}
          accessibilityViewIsModal
          testID="row-sheet">
          {content}
        </Pressable>
      </Pressable>
    </Overlay>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 560, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, paddingTop: sheetTop, paddingHorizontal: space.lg, gap: space.xs },
});
