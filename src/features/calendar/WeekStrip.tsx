import { StyleSheet, View } from 'react-native';
import { useLanguage } from '../../i18n';
import { intlLocale } from '../../i18n/language';
import { space, stroke, useTheme } from '../../theme';
import { Pressable } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { addDays, weekOf } from './time';
import { dateFormat } from '../../i18n/intlCache';

function at(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

export function WeekStrip({ day, today, onPick, testID }: { day: string; today: string; onPick: (day: string) => void; testID: string }) {
  const { colors } = useTheme();
  const { language } = useLanguage();
  const locale = intlLocale(language);
  const weekday = dateFormat(locale, { weekday: 'short', timeZone: 'UTC' });
  const fullDay = dateFormat(locale, { dateStyle: 'full', timeZone: 'UTC' });
  return (
    <View
      style={[styles.strip, { backgroundColor: colors.spine }]}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) => onPick(addDays(day, event.nativeEvent.actionName === 'increment' ? 1 : -1))}
      testID={testID}>
      {weekOf(day).map((one) => {
        const selected = one === day;
        return (
          <Pressable
            key={one}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={fullDay.format(at(one))}
            onPress={() => onPick(one)}
            style={styles.day}
            testID={`${testID}-${one}`}>
            <Text variant="footnote" tone="inkSoft" maxFontSizeMultiplier={1.3} numberOfLines={1}>
              {weekday.format(at(one))}
            </Text>
            <View style={[styles.date, selected ? { backgroundColor: colors.primary } : one === today ? { borderColor: colors.primary, borderWidth: stroke.thin } : null]}>
              <Text variant="button" maxFontSizeMultiplier={1.3} style={{ color: selected ? colors.onPrimary : colors.ink }}>
                {Number(one.slice(8, 10))}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.sm, paddingTop: space.x6, paddingBottom: space.sm },
  day: { flex: 1, alignItems: 'center', gap: space.xs, minHeight: 62 },
  date: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
