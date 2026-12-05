import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useKeyboardState } from 'react-native-keyboard-controller';
import { ApiError } from '../../api/odoo';
import { space, stroke, useTheme } from '../../theme';
import { useErrorText } from '../../ui/Blocks';
import { useBottomInset } from '../../ui/insets';

export function ActionBar({ children, testID }: { children: ReactNode; testID?: string }) {
  const { colors } = useTheme();
  const keyboardVisible = useKeyboardState((state) => state.isVisible);
  const bottom = useBottomInset(space.x10, keyboardVisible);
  return (
    <View style={[styles.bar, { backgroundColor: colors.surface, borderColor: colors.line, paddingBottom: bottom }]} testID={testID}>
      {children}
    </View>
  );
}

export function serverName(origin: string): string {
  const host = origin.replace(/^https?:\/\//, '').split(/[/:]/)[0] ?? '';
  return host.split('.')[0] || host;
}

export function useEmailErrorText() {
  const { t } = useTranslation();
  const fallback = useErrorText();
  return (error: unknown) => {
    if (!(error instanceof ApiError)) return fallback(error);
    const wait = error.body?.retry_after;
    if (error.code === 'email_login_cooldown' && typeof wait === 'number' && wait > 0) return t('email.errors.email_login_cooldown_for', { minutes: Math.max(1, Math.ceil(wait / 60)) });
    return t(`email.errors.${error.code}` as never, { defaultValue: fallback(error) }) as string;
  };
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.x10, paddingTop: space.x10, paddingHorizontal: space.lg, borderTopWidth: stroke.thin },
});
