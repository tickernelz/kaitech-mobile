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

const countKeys = { home: null, chat: 'tabs.unread', tasks: 'tasks.badge', work: null } as const satisfies Record<TabName, string | null>;

export type TabCount = { count: number; more: boolean };

export const noCount: TabCount = { count: 0, more: false };

export function tabSpoken(t: TFunction, name: TabName, { count, more }: TabCount): string {
  const label = t(`tabs.${name}`);
  const key = countKeys[name];
  if (!key || count <= 0) return label;
  return `${label}, ${more ? t(`${key}More` as never, { count }) : t(key, { count })}`;
}

export function badgeText({ count, more }: TabCount): string | undefined {
  if (count <= 0) return undefined;
  if (count > 99) return '99+';
  return more ? `${count}+` : String(count);
}
