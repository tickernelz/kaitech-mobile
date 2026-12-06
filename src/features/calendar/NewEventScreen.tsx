import { randomUUID } from 'expo-crypto';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { invalidate } from '../../api/resource';
import { useSession } from '../../auth/session';
import { useLanguage } from '../../i18n';
import { intlLocale } from '../../i18n/language';
import { readableWidth } from '../../layout/windowClass';
import { radius, space, stroke, useTheme } from '../../theme';
import { useErrorText } from '../../ui/Blocks';
import { Button } from '../../ui/Button';
import { ChipChoices } from '../../ui/Chips';
import { Icon, type IconName } from '../../ui/icons';
import { useBottomInset } from '../../ui/insets';
import { ToggleRow } from '../../ui/List';
import { Pressable } from '../../ui/Pressable';
import { PushHeader } from '../../ui/PushHeader';
import { SearchField } from '../../ui/SearchField';
import { Sheet, SheetItem } from '../../ui/Sheet';
import { Text } from '../../ui/Text';
import { TextField } from '../../ui/TextField';
import { showNotice } from '../../ui/undo';
import { DateGrid } from '../activity/DateGrid';
import { createEvent, findPeople, type Person } from './api';
import { laterSlot, slots, zoneToUtc } from './time';
import { dateFormat } from '../../i18n/intlCache';

const settleMs = 300;

type Picking = 'day' | 'start' | 'stop' | 'people' | null;

export function NewEventScreen({ day: initialDay, zone }: { day: string; zone: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { active } = useSession();
  const { language } = useLanguage();
  const locale = intlLocale(language);
  const errorText = useErrorText();
  const bottom = useBottomInset(space.xxl);
  const key = useRef(randomUUID());
  const [title, setTitle] = useState('');
  const [day, setDay] = useState(initialDay);
  const [allDay, setAllDay] = useState(false);
  const [start, setStart] = useState('09:00');
  const [stop, setStop] = useState('10:00');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [people, setPeople] = useState<Person[]>([]);
  const [picking, setPicking] = useState<Picking>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const dayLabel = dateFormat(locale, { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));

  const changed = <T,>(set: (value: T) => void) => (value: T) => {
    key.current = randomUUID();
    set(value);
  };

  const save = async () => {
    if (!active || busy) return;
    if (!title.trim()) {
      setProblem(t('calendar.titleMissing'));
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      await createEvent(
        active,
        {
          title: title.trim(),
          start: allDay ? day : zoneToUtc(day, start, zone),
          stop: allDay ? day : zoneToUtc(day, stop, zone),
          allDay,
          location: location.trim(),
          description: notes.trim(),
          partnerIds: people.map((person) => person.partnerId),
        },
        key.current,
      );
      invalidate(`${active.id}:calendar.`);
      showNotice(t('calendar.created', { title: title.trim() }));
      router.back();
    } catch (error) {
      setProblem(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="calendar-new">
      <PushHeader title={t('calendar.newTitle')} />
      <KeyboardAwareScrollView contentContainerStyle={[styles.content, { paddingBottom: bottom }]} keyboardShouldPersistTaps="handled" bottomOffset={space.xl}>
        <TextField label={t('calendar.fieldTitle')} value={title} onChangeText={changed(setTitle)} returnKeyType="next" testID="calendar-new-title" />
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          <Choice icon="calendar" label={t('calendar.fieldDay')} value={dayLabel} onPress={() => setPicking('day')} testID="calendar-new-day" />
          <View style={[styles.rule, { backgroundColor: colors.line }]} />
          <ToggleRow leading={<Icon name="clock" size={20} color={colors.inkSoft} />} title={t('calendar.allDay')} value={allDay} onChange={changed(setAllDay)} testID="calendar-new-all-day" />
          {allDay ? null : (
            <>
              <View style={[styles.rule, { backgroundColor: colors.line }]} />
              <Choice icon="play" label={t('calendar.fieldStart')} value={start.replace(':', '.')} onPress={() => setPicking('start')} testID="calendar-new-start" />
              <View style={[styles.rule, { backgroundColor: colors.line }]} />
              <Choice icon="stop" label={t('calendar.fieldStop')} value={stop.replace(':', '.')} onPress={() => setPicking('stop')} testID="calendar-new-stop" />
            </>
          )}
        </View>
        <TextField label={t('calendar.fieldLocation')} value={location} onChangeText={changed(setLocation)} testID="calendar-new-location" />
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          <Choice icon="people" label={t('calendar.fieldPeople')} value={people.length ? people.map((person) => person.name).join(', ') : t('calendar.onlyYou')} onPress={() => setPicking('people')} testID="calendar-new-people" />
        </View>
        <TextField label={t('calendar.fieldNotes')} value={notes} onChangeText={changed(setNotes)} multiline testID="calendar-new-notes" />
        {problem ? (
          <Text variant="footnote" tone="dangerInk" accessibilityRole="alert" testID="calendar-new-problem">
            {problem}
          </Text>
        ) : null}
        <Button label={t('calendar.save')} busy={busy} onPress={() => void save()} testID="calendar-new-save" />
      </KeyboardAwareScrollView>
      {picking === 'day' ? (
        <Sheet title={t('calendar.fieldDay')} onClose={() => setPicking(null)} testID="calendar-new-day-sheet">
          <DateGrid
            value={day}
            onChange={(next) => {
              changed(setDay)(next);
              setPicking(null);
            }}
            testID="calendar-new-grid"
          />
        </Sheet>
      ) : null}
      {picking === 'start' || picking === 'stop' ? (
        <Sheet title={t(picking === 'start' ? 'calendar.fieldStart' : 'calendar.fieldStop')} onClose={() => setPicking(null)} testID="calendar-new-time-sheet">
          <ChipChoices<string>
            role="radio"
            wrap
            options={slots.filter((slot) => picking === 'start' || slot > start).map((slot) => ({ value: slot, label: slot.replace(':', '.') }))}
            value={picking === 'start' ? start : stop}
            onChange={(slot) => {
              key.current = randomUUID();
              if (picking === 'start') {
                setStart(slot);
                if (stop <= slot) setStop(laterSlot(slot));
              } else setStop(slot);
              setPicking(null);
            }}
            testID="calendar-new-slots"
          />
        </Sheet>
      ) : null}
      {picking === 'people' ? (
        <PeopleSheet
          chosen={people}
          onDone={(next) => {
            changed(setPeople)(next);
            setPicking(null);
          }}
          onClose={() => setPicking(null)}
        />
      ) : null}
    </SafeAreaView>
  );
}

function Choice({ icon, label, value, onPress, testID }: { icon: IconName; label: string; value: string; onPress: () => void; testID: string }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} onPress={onPress} style={({ pressed }) => [styles.line, pressed && { backgroundColor: colors.surface2 }]} testID={testID}>
      <Icon name={icon} size={20} color={colors.inkSoft} />
      <View style={styles.flex}>
        <Text variant="footnote" tone="inkSoft">
          {label}
        </Text>
        <Text variant="bodyStrong" numberOfLines={2}>
          {value}
        </Text>
      </View>
      <Icon name="chevronDown" size={20} color={colors.inkSoft} />
    </Pressable>
  );
}

function PeopleSheet({ chosen, onDone, onClose }: { chosen: Person[]; onDone: (people: Person[]) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { active } = useSession();
  const errorText = useErrorText();
  const [typed, setTyped] = useState('');
  const [found, setFound] = useState<Person[] | null>(null);
  const [failed, setFailed] = useState<unknown>(null);
  const [picked, setPicked] = useState<Person[]>(chosen);

  useEffect(() => {
    if (!active) return;
    let live = true;
    const timer = setTimeout(
      () => {
        findPeople(active, typed.trim()).then(
          (people) => {
            if (!live) return;
            setFound(people);
            setFailed(null);
          },
          (error: unknown) => {
            if (live) setFailed(error);
          },
        );
      },
      typed ? settleMs : 0,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [active, typed]);

  const toggle = (person: Person) =>
    setPicked((current) => (current.some((one) => one.partnerId === person.partnerId) ? current.filter((one) => one.partnerId !== person.partnerId) : [...current, person]));
  const listed = [...picked, ...(found ?? []).filter((person) => !picked.some((one) => one.partnerId === person.partnerId))];

  return (
    <Sheet
      title={t('calendar.fieldPeople')}
      onClose={onClose}
      testID="calendar-people"
      footer={<Button label={t('calendar.peopleDone', { count: picked.length })} onPress={() => onDone(picked)} testID="calendar-people-done" />}>
      <SearchField label={t('calendar.findPeople')} value={typed} onChangeText={setTyped} autoCorrect={false} testID="calendar-people-search" />
      {failed ? (
        <Text variant="footnote" tone="dangerInk" testID="calendar-people-error">
          {errorText(failed)}
        </Text>
      ) : null}
      {found === null && !failed ? <ActivityIndicator color={colors.inkSoft} style={styles.loading} /> : null}
      {found && !listed.length ? (
        <Text variant="callout" tone="inkSoft" testID="calendar-people-none">
          {t('calendar.noPeople')}
        </Text>
      ) : null}
      {listed.map((person) => (
        <SheetItem
          key={person.partnerId}
          icon="contact"
          label={person.name}
          selected={picked.some((one) => one.partnerId === person.partnerId)}
          onPress={() => toggle(person)}
          testID={`calendar-people-${person.partnerId}`}
        />
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1 },
  content: { padding: space.lg, gap: space.md, width: '100%', maxWidth: readableWidth, alignSelf: 'center' },
  card: { borderRadius: radius.card, borderWidth: stroke.thin, overflow: 'hidden' },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingHorizontal: space.md, paddingVertical: space.sm },
  rule: { height: stroke.thin },
  loading: { paddingVertical: space.lg },
});
