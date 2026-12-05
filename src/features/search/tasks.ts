import type { Activity } from '../activity/odoo';

function folded(text: string): string {
  return text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function tasksMatching(activities: Activity[], query: string): Activity[] {
  const words = folded(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return activities.filter((activity) => {
    const text = folded(`${activity.summary} ${activity.typeName} ${activity.resName} ${activity.note}`);
    return words.every((word) => text.includes(word));
  });
}
