import { createContext, useContext } from 'react';
import type { LayoutChangeEvent, TextLayoutEvent } from 'react-native';

export type FoldProbe = {
  text: (key: string) => (event: TextLayoutEvent) => void;
  atom: (key: string) => (event: LayoutChangeEvent) => void;
};

export const FoldContext = createContext<FoldProbe | null>(null);

export type FoldLines = (key: string) => number | undefined;

export const FoldLinesContext = createContext<FoldLines | null>(null);

export type FoldScroll = { listTop: () => number | null; offset: () => number; scrollBy: (delta: number) => void; holdEnd: () => void };

export const FoldScrollContext = createContext<FoldScroll | null>(null);

export function useFoldProbe(): FoldProbe | null {
  return useContext(FoldContext);
}

export function useFoldLines(): FoldLines | null {
  return useContext(FoldLinesContext);
}
