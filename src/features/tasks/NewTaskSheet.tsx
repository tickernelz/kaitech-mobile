import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSession } from '../../auth/session';
import { radius, space, stroke, useTheme } from '../../theme';
import { Button } from '../../ui/Button';
import { Segmented, useErrorText } from '../../ui/Blocks';
import { FilterChip } from '../../ui/Chips';
import { SearchField } from '../../ui/SearchField';
import { Sheet, SheetItem } from '../../ui/Sheet';
import { Text } from '../../ui/Text';
import { TextField } from '../../ui/TextField';
import { chipBand, chipRowGap } from '../../ui/touch';
import { DateGrid } from '../activity/DateGrid';
import { useDueLabel } from '../activity/due';
import { isoDay, people, type Person } from '../activity/odoo';
import { createTask, projects, type Project } from './project';

function shifted(days: number): string {
  const day = new Date();
  day.setDate(day.getDate() + days);
  return isoDay(day);
}

const urgencies = ['0', '1', '2', '3'] as const;
type Urgency = (typeof urgencies)[number];
const urgencyKeys = { '0': 'low', '1': 'medium', '2': 'high', '3': 'critical' } as const;
type Picking = 'date' | 'person' | 'project' | null;

function useSearch<T>(enabled: boolean, query: string, find: (text: string) => Promise<T[]>): T[] {
  const [found, setFound] = useState<T[]>([]);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const timer = setTimeout(() => {
      find(query.trim())
        .then((rows) => live && setFound(rows))
        .catch(() => live && setFound([]));
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [enabled, query, find]);
  return found;
}

export function NewTaskSheet({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { active } = useSession();
  const errorText = useErrorText();
  const due = useDueLabel();
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [project, setProject] = useState<Project | null>(null);
  const [assignee, setAssignee] = useState<Person | null>(active ? { id: active.userId, name: active.name } : null);
  const [deadline, setDeadline] = useState(() => shifted(1));
  const [urgency, setUrgency] = useState<Urgency>('0');
  const [picking, setPicking] = useState<Picking>(null);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const findPeople = useCallback((text: string) => (active ? people(active, text) : Promise.resolve([])), [active]);
  const findProjects = useCallback((text: string) => (active ? projects(active, text) : Promise.resolve([])), [active]);
  const foundPeople = useSearch(picking === 'person', query, findPeople);
  const foundProjects = useSearch(picking === 'project', query, findProjects);
  const personal = project === null;
  const quick = [
    { key: 'today', label: t('activities.snooze.today'), iso: shifted(0) },
    { key: 'tomorrow', label: t('activities.snooze.tomorrow'), iso: shifted(1) },
    { key: 'week', label: t('activities.inAWeek'), iso: shifted(7) },
  ];
  const quickPicked = quick.some((option) => option.iso === deadline);

  const toggle = (next: Exclude<Picking, null>) => {
    setQuery('');
    setPicking(picking === next ? null : next);
  };

  const save = async () => {
    if (!active || busy) return;
    if (!name.trim()) {
      setFailed(t('tasks.nameNeeded'));
      return;
    }
    setBusy(true);
    setFailed(null);
    try {
      await createTask(active, {
        name,
        note,
        deadline,
        projectId: project?.id ?? null,
        userId: personal ? active.userId : (assignee?.id ?? active.userId),
        priority: personal ? 0 : Number(urgency),
      });
      onSaved();
    } catch (error) {
      setFailed(errorText(error));
      setBusy(false);
    }
  };

  return (
    <Sheet title={t('tasks.new')} onClose={onClose} testID="task-new">
      <TextField label={t('tasks.fields.name')} value={name} onChangeText={setName} maxLength={200} testID="task-new-name" />
      <View style={styles.block}>
        <Text variant="label" tone="inkSoft">
          {t('tasks.fields.project')}
        </Text>
        <SheetItem icon={personal ? 'lock' : 'folder'} label={project?.name ?? t('tasks.personal')} detail={personal ? t('tasks.personalHint') : undefined} onPress={() => toggle('project')} testID="task-new-project" />
        {picking === 'project' ? (
          <View style={[styles.picker, { borderColor: colors.line }]}>
            <SearchField label={t('tasks.findProject')} value={query} onChangeText={setQuery} autoFocus testID="task-new-project-search" />
            <SheetItem
              icon={personal ? 'check' : 'lock'}
              label={t('tasks.personal')}
              onPress={() => {
                setProject(null);
                setPicking(null);
              }}
              testID="task-new-project-personal"
            />
            {foundProjects.map((row) => (
              <SheetItem
                key={row.id}
                icon={row.id === project?.id ? 'check' : 'folder'}
                label={row.name}
                onPress={() => {
                  setProject(row);
                  setPicking(null);
                }}
                testID={`task-new-project-${row.id}`}
              />
            ))}
          </View>
        ) : null}
      </View>
      {personal ? null : (
        <View style={styles.block}>
          <Text variant="label" tone="inkSoft">
            {t('tasks.fields.assignee')}
          </Text>
          <SheetItem icon="people" label={assignee?.name ?? t('activities.nobody')} onPress={() => toggle('person')} testID="task-new-assignee" />
          {picking === 'person' ? (
            <View style={[styles.picker, { borderColor: colors.line }]}>
              <SearchField label={t('activities.findPerson')} value={query} onChangeText={setQuery} autoFocus testID="task-new-assignee-search" />
              {foundPeople.map((person) => (
                <SheetItem
                  key={person.id}
                  icon={person.id === assignee?.id ? 'check' : 'people'}
                  label={person.name}
                  onPress={() => {
                    setAssignee(person);
                    setPicking(null);
                  }}
                  testID={`task-new-assignee-${person.id}`}
                />
              ))}
            </View>
          ) : null}
        </View>
      )}
      <View style={styles.block}>
        <Text variant="label" tone="inkSoft">
          {t('tasks.fields.due')}
        </Text>
        <View accessibilityRole="radiogroup" style={styles.quick}>
          {quick.map((option) => (
            <FilterChip key={option.key} role="radio" label={option.label} selected={deadline === option.iso} onPress={() => setDeadline(option.iso)} testID={`task-new-due-${option.key}`} />
          ))}
          <FilterChip role="radio" label={quickPicked ? t('activities.pickDate') : due(deadline)} selected={!quickPicked} onPress={() => toggle('date')} testID="task-new-due-pick" />
        </View>
        {picking === 'date' ? <DateGrid value={deadline} onChange={setDeadline} testID="task-new-date" /> : null}
      </View>
      {personal ? null : (
        <View style={styles.block}>
          <Text variant="label" tone="inkSoft">
            {t('tasks.fields.urgency')}
          </Text>
          <Segmented options={urgencies.map((value) => ({ value, label: t(`tasks.urgency.${urgencyKeys[value]}`) }))} value={urgency} onChange={setUrgency} inset={0} testID="task-new-urgency" />
        </View>
      )}
      <TextField label={t('activities.note')} value={note} onChangeText={setNote} multiline style={styles.note} testID="task-new-note" />
      {failed ? (
        <Text variant="footnote" tone="dangerInk" accessibilityLiveRegion="polite" testID="task-new-error">
          {failed}
        </Text>
      ) : null}
      <Button label={t('tasks.save')} busy={busy} onPress={() => void save()} testID="task-new-save" />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  block: { gap: space.xs, paddingVertical: space.xs },
  quick: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.sm, rowGap: chipRowGap, ...chipBand },
  picker: { borderWidth: stroke.thin, borderRadius: radius.md, padding: space.sm, gap: space.xs },
  note: { minHeight: 88, textAlignVertical: 'top' },
});
