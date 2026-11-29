import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { ApiError } from '../../api/odoo';
import { AppError } from '../../auth/errors';
import { radius, space, stroke, useTheme, type Colors } from '../../theme';
import { duration, useMotion } from '../../theme/motion';
import { ChipChoices } from '../../ui/Chips';
import { Button } from '../../ui/Button';
import { Icon, type IconName } from '../../ui/icons';
import { Text } from '../../ui/Text';

const stateIn = FadeIn.duration(duration.base);
const stateOut = FadeOut.duration(duration.quick);

type Tone = 'neutral' | 'select' | 'ok' | 'warn' | 'danger' | 'info';

const chipColors: Record<Tone, [keyof Colors, keyof Colors]> = {
  neutral: ['surface2', 'inkSoft'],
  select: ['select', 'selectInk'],
  ok: ['okBand', 'okInk'],
  warn: ['warnBand', 'warnInk'],
  danger: ['dangerBand', 'dangerInk'],
  info: ['infoBand', 'infoInk'],
};

export function Chip({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  const { colors } = useTheme();
  const [fill, ink] = chipColors[tone];
  return (
    <View style={[styles.chip, { backgroundColor: colors[fill] }]}>
      <Text variant="label" style={{ color: colors[ink] }}>
        {label}
      </Text>
    </View>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  inset,
  testID,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
  inset?: number;
  testID?: string;
}) {
  return <ChipChoices role="tab" options={options} value={value} onChange={onChange} inset={inset} testID={testID} />;
}

export function Card({ children, style, testID }: { children: ReactNode; style?: object; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View testID={testID} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }, style]}>
      {children}
    </View>
  );
}

export function errorKey(error: unknown): string {
  if (error instanceof AppError) return `errors.${error.code}`;
  if (error instanceof ApiError) return `discovery.errors.${error.code}`;
  return 'errors.unknown';
}

export function useErrorText() {
  const { t } = useTranslation();
  return (error: unknown) => {
    if (error instanceof ApiError && error.detail?.trim()) return error.detail.trim();
    return t(errorKey(error) as never, { defaultValue: t('errors.unknown') }) as string;
  };
}

export function StateView({
  offline,
  loading,
  error,
  empty,
  onRetry,
  testID,
}: {
  offline?: boolean;
  loading?: boolean;
  error?: unknown;
  empty?: { title: string; body?: string; icon: IconName };
  onRetry?: () => void;
  testID?: string;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const errorText = useErrorText();
  const enter = useMotion(stateIn);
  const leave = useMotion(stateOut);
  if (offline) {
    return (
      <Animated.View key="offline" entering={enter} exiting={leave} style={styles.state} testID={testID ? `${testID}-offline` : undefined}>
        <Icon name="cloudOff" size={48} color={colors.inkFaint} />
        <Text variant="headline" style={styles.center} accessibilityRole="alert">
          {t('network.offlineTitle')}
        </Text>
        <Text variant="callout" tone="inkSoft" style={styles.center}>
          {t('network.offlineBody')}
        </Text>
      </Animated.View>
    );
  }
  if (loading) {
    return (
      <Animated.View key="loading" entering={enter} exiting={leave} style={styles.state} testID={testID ? `${testID}-loading` : undefined}>
        <ActivityIndicator accessibilityLabel={t('discovery.loading')} />
      </Animated.View>
    );
  }
  if (error) {
    return (
      <Animated.View key="error" entering={enter} exiting={leave} style={styles.state} testID={testID ? `${testID}-error` : undefined}>
        <Text variant="headline" style={styles.center} accessibilityRole="alert">
          {errorText(error)}
        </Text>
        {onRetry ? <Button kind="secondary" label={t('discovery.retry')} onPress={onRetry} /> : null}
      </Animated.View>
    );
  }
  if (empty) {
    return (
      <Animated.View key="empty" entering={enter} exiting={leave} style={styles.state} testID={testID ? `${testID}-empty` : undefined}>
        <Icon name={empty.icon} size={48} color={colors.inkFaint} />
        <Text variant="headline" style={styles.center}>
          {empty.title}
        </Text>
        {empty.body ? (
          <Text variant="callout" tone="inkSoft" style={styles.center}>
            {empty.body}
          </Text>
        ) : null}
      </Animated.View>
    );
  }
  return null;
}

export const styles = StyleSheet.create({
  chip: { alignSelf: 'flex-start', borderRadius: radius.pill, paddingHorizontal: space.sm + 2, paddingVertical: 2 },
  card: { borderRadius: radius.card, borderWidth: stroke.thin, padding: space.lg, gap: space.sm },
  state: { alignItems: 'center', gap: space.md, paddingHorizontal: space.xl, paddingTop: space.xxl, paddingBottom: space.xl },
  center: { textAlign: 'center' },
});
