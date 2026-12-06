import { createContext, useContext } from 'react';

export const InRail = createContext(false);

export function useInRail(): boolean {
  return useContext(InRail);
}

const railModules = ['/approvals', '/email', '/files', '/calendar', '/tables', '/attendance', '/leave', '/contracts', '/mom'];

export function railModule(pathname: string): boolean {
  return railModules.some((root) => pathname === root || pathname.startsWith(`${root}/`));
}
