import { StyleSheet, View } from 'react-native';
import { dateFormat } from '../../i18n/intlCache';
import { useLanguage } from '../../i18n';
import { intlLocale } from '../../i18n/language';
import { space, stroke, useTheme } from '../../theme';
import { Pressable } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { addDays, weekOf } from './time';

export function monthGrid(day: string): string[] {
  const start = weekOf(`${day.slice(0, 8)}01`)[0];
  return Array.from({ length: 42 }, (_, index) => addDays(start, index));
}

function at(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

export function MonthGrid({ day, today, busy, onPick }: { day: string; today: string; busy: Set<string>; onPick: (day: string) => void }) {
  const { colors } = useTheme();
  const { language } = useLanguage();
  const locale = intlLocale(language);
  const weekday = dateFormat(locale, { weekday: 'short', timeZone: 'UTC' });
  const fullDay = dateFormat(locale, { dateStyle: 'full', timeZone: 'UTC' });
  const days = monthGrid(day);
  const month = day.slice(0, 7);
  const weeks = Array.from({ length: 6 }, (_, index) => days.slice(index * 7, index * 7 + 7));
  return (
    <View style={styles.wrap} testID="calendar-month">
      <View style={styles.names}>
        {days.slice(0, 7).map((one) => (
          <Text key={one} variant="footnote" tone="inkSoft" maxFontSizeMultiplier={1.3} style={styles.name} numberOfLines={1}>
            {weekday.format(at(one))}
          </Text>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={week[0]} style={styles.week}>
          {week.map((one) => {
            const selected = one === day;
            const inMonth = one.slice(0, 7) === month;
            const marked = busy.has(one);
            return (
              <Pressable
                key={one}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={fullDay.format(at(one))}
                onPress={() => onPick(one)}
                style={({ pressed }) => [styles.cell, { borderColor: colors.line }, pressed && { backgroundColor: colors.surface2 }]}
                testID={`calendar-month-${one}`}>
                <View style={[styles.date, selected ? { backgroundColor: colors.primary } : one === today ? { borderColor: colors.primary, borderWidth: stroke.thin } : null]}>
                  <Text variant="button" maxFontSizeMultiplier={1.3} style={{ color: selected ? colors.onPrimary : inMonth ? colors.ink : colors.inkFaint }}>
                    {Number(one.slice(8, 10))}
                  </Text>
                </View>
                <View style={styles.marks}>{marked ? <View style={[styles.dot, { backgroundColor: colors.focus }]} testID={`calendar-month-dot-${one}`} /> : null}</View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: space.x20, paddingVertical: space.sm },
  names: { flexDirection: 'row', paddingVertical: space.sm },
  name: { flex: 1, textAlign: 'center' },
  week: { flexDirection: 'row' },
  cell: { flex: 1, height: 86, alignItems: 'center', gap: 2, paddingTop: space.sm, borderTopWidth: stroke.thin },
  date: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  marks: { height: 8, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
