import { createContext, useContext } from 'react';
import { PixelRatio } from 'react-native';

const label = 16;
const largestLabelScale = 1.3;
export const tabBarHeight = 10 + 32 + 4 + label;

export function tabBarRowHeight(fontScale: number = PixelRatio.getFontScale()): number {
  return tabBarHeight + Math.ceil(label * (Math.min(Math.max(fontScale, 1), largestLabelScale) - 1));
}

export function tabBarCover(bottomInset: number, fontScale?: number): number {
  return bottomInset + tabBarRowHeight(fontScale);
}

export const TabBarSpace = createContext(0);

export function useTabBarSpace(): number {
  return useContext(TabBarSpace);
}
