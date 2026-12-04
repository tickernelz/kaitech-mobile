import { createContext, useContext } from 'react';

export const tabBarHeight = 72;

export function tabBarCover(bottomInset: number): number {
  return bottomInset + tabBarHeight;
}

export const TabBarSpace = createContext(0);

export function useTabBarSpace(): number {
  return useContext(TabBarSpace);
}
