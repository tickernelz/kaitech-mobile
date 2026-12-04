import type { TFunction } from 'i18next';
import { can, type Access } from '../auth/access';
import type { IconName } from '../ui/icons';

export type TabName = 'home' | 'chat' | 'tasks' | 'work';

export const allTabs: TabName[] = ['home', 'chat', 'tasks', 'work'];

export const routes: Record<TabName, { name: string; href: '/home' | '/' | '/tasks' | '/work' }> = {
  home: { name: 'home', href: '/home' },
  chat: { name: 'index', href: '/' },
  tasks: { name: 'tasks', href: '/tasks' },
  work: { name: 'work', href: '/work' },
};

export const tabIcons = { home: 'home', chat: 'chat', tasks: 'tasks', work: 'work' } as const satisfies Record<TabName, IconName>;

export function tabsFor(access: Access): TabName[] {
  return allTabs.filter((name) => {
    if (name === 'chat') return true;
    if (name === 'home') return can(access, 'client.home') || can(access, 'team');
    return can(access, 'team');
  });
}

const countKeys = { home: null, chat: 'tabs.unread', tasks: 'activities.pending', work: null } as const satisfies Record<TabName, string | null>;

export function tabSpoken(t: TFunction, name: TabName, count: number): string {
  const label = t(`tabs.${name}`);
  const key = countKeys[name];
  return key && count > 0 ? `${label}, ${t(key, { count })}` : label;
}

export function badgeText(count: number): string | undefined {
  if (count <= 0) return undefined;
  return count > 99 ? '99+' : String(count);
}
