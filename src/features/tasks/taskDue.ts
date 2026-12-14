import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useDueLabel } from '../activity/due';
import { dueDay, dueTime, type ProjectTask } from './project';

export function useTaskDueLabel() {
  const { i18n } = useTranslation();
  const due = useDueLabel();
  return useCallback(
    (task: Pick<ProjectTask, 'deadline' | 'reminder'>) => {
      const day = dueDay(task);
      if (!day) return '';
      const at = dueTime(task);
      const time = at ? new Intl.DateTimeFormat(i18n.language, { hour: '2-digit', minute: '2-digit' }).format(at) : '';
      return [due(day, true), time].filter(Boolean).join(' ');
    },
    [due, i18n.language],
  );
}
