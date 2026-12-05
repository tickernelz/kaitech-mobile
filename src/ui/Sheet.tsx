import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Overlay } from './Overlay';
import { Pressable } from './Pressable';
import { useTranslation } from 'react-i18next';
import { useKeyboardState } from 'react-native-keyboard-controller';
import { radius, space, useTheme } from '../theme';
import { Text } from './Text';
import { Icon, type IconName } from './icons';
import { useBottomInset } from './insets';

export function Sheet({
  title,
  detail,
  onClose,
  onBack,
  children,
  footer,
  scroll = true,
  gap = space.xs,
  testID,
}: {
  title?: string;
  detail?: string;
  onClose: () => void;
  onBack?: () => void;
  children: ReactNode;
  footer?: ReactNode;
  scroll?: boolean;
  gap?: number;
  testID?: string;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const keyboard = useKeyboardState((state) => (state.isVisible ? state.height : 0));
  const bottomInset = useBottomInset(space.lg, keyboard > 0);
  const head = title ? (
    <SheetHead title={title} detail={detail} onBack={onBack} onClose={onClose} backTestID={testID ? `${testID}-back` : undefined} closeTestID={testID ? `${testID}-close` : undefined} titleTestID={testID ? `${testID}-title` : undefined} />
  ) : null;
  const body = scroll ? (
    <ScrollView style={styles.grow} contentContainerStyle={[styles.body, { gap }]} testID={testID ? `${testID}-body` : undefined} keyboardShouldPersistTaps="handled" bounces={false}>
      {head}
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.body, { gap }]} testID={testID ? `${testID}-body` : undefined}>
      {head}
      {children}
    </View>
  );
  const foot = footer ? <View style={styles.footer}>{footer}</View> : null;
  return (
    <Overlay visible transparent animationType="fade" onRequestClose={onBack ?? onClose} supportedOrientations={['portrait', 'landscape']} testID={testID ? `${testID}-modal` : undefined}>
      <Pressable
        style={[styles.scrim, { backgroundColor: colors.scrim, paddingBottom: keyboard }]}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={t('sheet.close')}
        testID={testID ? `${testID}-backdrop` : undefined}>
        <Pressable
          style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: bottomInset }]}
          onPress={() => undefined}
          accessibilityViewIsModal
          testID={testID}>
          <SheetHandle testID={testID ? `${testID}-handle` : undefined} />
          {body}
          {foot}
        </Pressable>
      </Pressable>
    </Overlay>
  );
}

export function SheetHandle({ gap = 0, testID }: { gap?: number; testID?: string }) {
  const { colors } = useTheme();
  return <View style={[styles.handle, { backgroundColor: colors.line, marginBottom: space.x14 - gap }]} testID={testID} />;
}

export function SheetHead({
  title,
  detail,
  onBack,
  onClose,
  titleLines,
  backTestID,
  closeTestID,
  titleTestID,
}: {
  title: string;
  detail?: string;
  onBack?: () => void;
  onClose?: () => void;
  titleLines?: number;
  backTestID?: string;
  closeTestID?: string;
  titleTestID?: string;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={styles.head}>
      {onBack ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t('row.back')} onPress={onBack} style={styles.close} testID={backTestID}>
          <Icon name="back" color={colors.ink} />
        </Pressable>
      ) : null}
      <View style={styles.fill}>
        <Text variant="hero" accessibilityRole="header" numberOfLines={titleLines} testID={titleTestID}>
          {title}
        </Text>
        {detail ? (
          <Text variant="footnote" tone="inkSoft">
            {detail}
          </Text>
        ) : null}
      </View>
      {onClose ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t('sheet.close')} onPress={onClose} style={styles.close} testID={closeTestID}>
          <Icon name="close" color={colors.inkSoft} />
        </Pressable>
      ) : null}
    </View>
  );
}

export const sheetTop = space.x10;

export function SheetItem({
  icon,
  label,
  detail,
  onPress,
  disabled,
  danger,
  selected,
  next,
  testID,
}: {
  icon?: IconName;
  label: string;
  detail?: string;
  onPress?: () => void;
  disabled?: boolean;
  danger?: boolean;
  selected?: boolean;
  next?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  const ink = danger ? colors.dangerInk : colors.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      accessibilityState={{ disabled: !!disabled, selected }}
      disabled={disabled || !onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.item, detail ? styles.itemTall : null, (pressed || selected) && { backgroundColor: colors.surface2 }, disabled && styles.dim]}
      testID={testID}>
      {icon ? <Icon name={icon} size={22} color={ink} /> : null}
      <View style={styles.fill}>
        <Text variant="bodyStrong" style={{ color: ink }}>
          {label}
        </Text>
        {detail ? (
          <Text variant="footnote" tone="inkSoft" numberOfLines={2}>
            {detail}
          </Text>
        ) : null}
      </View>
      {selected ? <Icon name="check" color={colors.primary} /> : null}
      {next ? <Icon name="forward" size={20} color={colors.inkFaint} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  grow: { flexGrow: 0 },
  scrim: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 560, maxHeight: '88%', borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, paddingTop: sheetTop },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2 },
  body: { paddingHorizontal: space.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48, paddingBottom: space.x10 },
  close: { borderRadius: radius.pill, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  footer: { paddingHorizontal: space.lg, paddingTop: space.md, gap: space.sm },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.x14, minHeight: 48, paddingHorizontal: space.sm, borderRadius: radius.md },
  itemTall: { paddingVertical: space.sm },
  dim: { opacity: 0.5 },
  section: { paddingHorizontal: space.sm, paddingTop: space.sm, paddingBottom: space.xs },
});

export function SheetSection({ title }: { title: string }) {
  return (
    <Text variant="label" tone="inkSoft" accessibilityRole="header" style={styles.section}>
      {title}
    </Text>
  );
}
