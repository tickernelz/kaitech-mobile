import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { tabBarCover } from '../layout/tabBar';
import { useWindowClass } from '../layout/windowClass';
import { radius, space, useTheme } from '../theme';
import { useBottomInset } from './insets';
import { FloatingSurface } from './FloatingSurface';
import { useSurface } from './glass';
import { Text } from './Text';
import { flushUndo, primeUndoWindow, setUndoBarHeight, undoBarMinHeight, undoLast, useUndo, type UndoState } from './undo';

export function UndoBar({ clearTabs }: { clearTabs: boolean }) {
  const shown = useUndo();
  useEffect(() => {
    primeUndoWindow();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'background') flushUndo();
    });
    return () => subscription.remove();
  }, []);
  return shown ? <Bar shown={shown} clearTabs={clearTabs} /> : null;
}

function Bar({ shown, clearTabs }: { shown: NonNullable<UndoState>; clearTabs: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const bottomInset = useBottomInset(0);
  const clear = useBottomInset(space.lg);
  const { windowClass } = useWindowClass();
  const glass = useSurface() === 'glass';
  const ink = glass ? colors.ink : colors.canvas;
  const bottom = clearTabs && windowClass === 'compact' ? tabBarCover(bottomInset) + space.sm : clear;
  const plain = shown.failed || shown.notice;
  useEffect(() => () => setUndoBarHeight(undoBarMinHeight), []);
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom }]}>
      <FloatingSurface
        onLayout={(event) => setUndoBarHeight(event.nativeEvent.layout.height)}
        solid={colors.ink}
        accessibilityLiveRegion="polite"
        style={styles.bar}
        testID={shown.notice ? 'snackbar' : shown.failed ? 'undo-failed' : 'undo-bar'}>
        <Text variant="callout" numberOfLines={shown.notice ? 4 : 2} style={[styles.flex, styles.line, { color: ink }]}>
          {shown.failed ? shown.label || t('row.failed') : shown.label}
        </Text>
        {plain ? null : (
          <Pressable accessibilityRole="button" onPress={undoLast} hitSlop={8} style={styles.action} testID="undo-action">
            <Text variant="callout" style={[styles.strong, { color: ink }]}>
              {t('row.undo')}
            </Text>
          </Pressable>
        )}
      </FloatingSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: space.lg },
  bar: { width: '100%', maxWidth: 560, minHeight: undoBarMinHeight, borderRadius: radius.pill, paddingLeft: space.lg, paddingRight: space.sm, flexDirection: 'row', alignItems: 'center', gap: space.md },
  line: { paddingVertical: space.md },
  action: { borderRadius: radius.pill, minHeight: 44, minWidth: 64, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.md },
  strong: { fontWeight: '600' },
});
