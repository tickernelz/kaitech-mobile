import type { TFunction } from 'i18next';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useSession } from '../../auth/session';
import { radius, space, useTheme } from '../../theme';
import { useErrorText } from '../../ui/Blocks';
import { Icon } from '../../ui/icons';
import { Pressable } from '../../ui/Pressable';
import { SearchField } from '../../ui/SearchField';
import { Sheet } from '../../ui/Sheet';
import { Text } from '../../ui/Text';
import { shortDay } from '../attendance/format';
import { readSubstitutes, type Clash, type Substitute } from './api';

const searchDelayMs = 250;

type Translate = TFunction;

export function clashText(clash: Clash, t: Translate, locale: string): string {
  const range = clash.dateFrom && clash.dateTo ? (clash.dateFrom === clash.dateTo ? shortDay(clash.dateFrom, locale) : `${shortDay(clash.dateFrom, locale)} – ${shortDay(clash.dateTo, locale)}`) : '';
  if (clash.code === 'on_leave') return t('leave.clash.onLeave', { range });
  if (clash.code === 'covering') return t('leave.clash.covering', { range });
  return t('leave.clash.notWorking');
}

export function SubstituteSheet({
  from,
  to,
  selected,
  onPick,
  onClose,
}: {
  from: string | null;
  to: string | null;
  selected: number | null;
  onPick: (substitute: Substitute) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const { active } = useSession();
  const errorText = useErrorText();
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState<Substitute[] | null>(null);
  const [failed, setFailed] = useState<unknown>(null);
  const turn = useRef(0);

  useEffect(() => {
    if (!active || !from || !to) return undefined;
    const mine = ++turn.current;
    const timer = setTimeout(() => {
      readSubstitutes(active, from, to, query)
        .then((found) => {
          if (turn.current !== mine) return;
          setPeople(found);
          setFailed(null);
        })
        .catch((error: unknown) => {
          if (turn.current === mine) setFailed(error ?? new Error('failed'));
        });
    }, searchDelayMs);
    return () => clearTimeout(timer);
  }, [active, from, to, query]);

  return (
    <Sheet title={t('leave.substitute')} detail={from && to ? t('leave.substituteFor', { range: from === to ? shortDay(from, i18n.language) : `${shortDay(from, i18n.language)} – ${shortDay(to, i18n.language)}` }) : undefined} onClose={onClose} testID="leave-substitutes">
      {!from || !to ? (
        <Text variant="callout" tone="inkSoft" testID="leave-substitutes-dates">
          {t('leave.datesFirst')}
        </Text>
      ) : (
        <>
          <SearchField label={t('leave.findSubstitute')} value={query} onChangeText={setQuery} autoCorrect={false} testID="leave-substitutes-search" />
          {failed ? (
            <Text variant="footnote" tone="dangerInk" accessibilityRole="alert" testID="leave-substitutes-error">
              {errorText(failed)}
            </Text>
          ) : people === null ? (
            <ActivityIndicator accessibilityLabel={t('discovery.loading')} style={styles.loading} />
          ) : people.length === 0 ? (
            <Text variant="callout" tone="inkSoft" testID="leave-substitutes-none">
              {t('leave.noSubstitute')}
            </Text>
          ) : (
            people.map((person) => {
              const clash = person.clashes[0];
              const detail = clash ? clashText(clash, t, i18n.language) : [person.jobTitle, person.department].filter(Boolean).join(' · ');
              const chosen = person.id === selected;
              return (
                <Pressable
                  key={person.id}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !person.available, selected: chosen }}
                  accessibilityLabel={[person.name, detail].filter(Boolean).join(', ')}
                  disabled={!person.available}
                  onPress={() => onPick(person)}
                  style={({ pressed }) => [styles.item, (pressed || chosen) && { backgroundColor: colors.surface2 }]}
                  testID={`leave-substitute-${person.id}`}>
                  <View style={styles.fill}>
                    <Text variant="bodyStrong" tone={person.available ? 'ink' : 'inkSoft'}>
                      {person.name}
                    </Text>
                    {detail ? (
                      <Text variant="footnote" tone={clash ? 'dangerInk' : 'inkSoft'} numberOfLines={2}>
                        {detail}
                      </Text>
                    ) : null}
                  </View>
                  {chosen ? <Icon name="check" color={colors.primary} /> : null}
                </Pressable>
              );
            })
          )}
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  loading: { paddingVertical: space.lg },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.x14, minHeight: 56, paddingHorizontal: space.sm, paddingVertical: space.sm, borderRadius: radius.md },
});
