import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { ApiError } from '../api/odoo';
import { AppError } from '../auth/errors';
import { radius, shadow, space, stroke, useTheme, type Colors } from '../theme';
import { Appear } from './Appear';
import { Pressable } from './Pressable';
import { Button } from './Button';
import { Icon, type IconName } from './icons';
import { Text } from './Text';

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
      <View style={[styles.dot, { backgroundColor: colors[ink] }]} />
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
  const { colors } = useTheme();
  const scrolling = inset !== undefined;
  const track = (
    <View accessibilityRole="tablist" style={[styles.track, { backgroundColor: colors.surface2 }]} testID={testID}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            hitSlop={{ top: space.xs, bottom: space.xs }}
            style={[scrolling ? styles.segmentFitted : styles.segment, selected && { backgroundColor: colors.surface, boxShadow: shadow.segment }]}
            testID={testID ? `${testID}-${option.value}` : undefined}>
            <Text variant="button" numberOfLines={2} maxFontSizeMultiplier={1.3} tone={selected ? 'ink' : 'inkSoft'} style={styles.center}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
  if (!scrolling) return track;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scroller} contentContainerStyle={[styles.scrolled, { paddingHorizontal: inset }]}>
      {track}
    </ScrollView>
  );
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
  empty?: { title: string; body?: string } & ({ icon: IconName } | { art: ReactNode });
  onRetry?: () => void;
  testID?: string;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const errorText = useErrorText();
  if (offline) {
    return (
      <Appear key="offline" style={styles.state} testID={testID ? `${testID}-offline` : undefined}>
        <Icon name="cloudOff" size={48} color={colors.inkFaint} />
        <Text variant="headline" style={styles.center} accessibilityRole="alert">
          {t('network.offlineTitle')}
        </Text>
        <Text variant="callout" tone="inkSoft" style={styles.center}>
          {t('network.offlineBody')}
        </Text>
      </Appear>
    );
  }
  if (loading) {
    return (
      <Appear key="loading" style={styles.state} testID={testID ? `${testID}-loading` : undefined}>
        <ActivityIndicator accessibilityLabel={t('discovery.loading')} />
      </Appear>
    );
  }
  if (error) {
    return (
      <Appear key="error" style={styles.state} testID={testID ? `${testID}-error` : undefined}>
        <Text variant="headline" style={styles.center} accessibilityRole="alert">
          {errorText(error)}
        </Text>
        {onRetry ? <Button kind="secondary" label={t('discovery.retry')} onPress={onRetry} /> : null}
      </Appear>
    );
  }
  if (empty) {
    return (
      <Appear key="empty" style={styles.state} testID={testID ? `${testID}-empty` : undefined}>
        {'art' in empty ? empty.art : <Icon name={empty.icon} size={48} color={colors.inkFaint} />}
        <Text variant="headline" style={styles.center}>
          {empty.title}
        </Text>
        {empty.body ? (
          <Text variant="callout" tone="inkSoft" style={styles.center}>
            {empty.body}
          </Text>
        ) : null}
      </Appear>
    );
  }
  return null;
}

export const styles = StyleSheet.create({
  chip: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: space.x5, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: space.x3 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  track: { flexDirection: 'row', flexGrow: 1, gap: 2, padding: space.xs, borderRadius: radius.field },
  segment: { flexGrow: 1, flexBasis: 0, minHeight: 40, minWidth: 64, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.sm, paddingVertical: space.xs, borderRadius: radius.md },
  segmentFitted: { flexGrow: 0, flexShrink: 0, minHeight: 40, minWidth: 64, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.md, paddingVertical: space.xs, borderRadius: radius.md },
  scroller: { flexGrow: 0 },
  scrolled: { flexGrow: 1 },
  card: { borderRadius: radius.card, borderWidth: stroke.thin, padding: space.md, gap: space.sm },
  state: { alignItems: 'center', gap: space.md, paddingHorizontal: space.xl, paddingTop: space.xxl, paddingBottom: space.xl },
  center: { textAlign: 'center' },
});
