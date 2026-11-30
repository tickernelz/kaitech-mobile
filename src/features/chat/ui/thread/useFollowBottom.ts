import type { FlashListRef } from '@shopify/flash-list';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { setThreadAtBottom } from '../../chat';
import { placeAfterScroll } from '../../bottom';

const glideSettleMs = 700;

export type FollowBottom = {
  away: boolean;
  far: boolean;
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onHand: () => void;
  onContentSize: () => void;
  onResize: () => void;
  onFirstLook: (lastRowShown: boolean) => void;
  leave: () => void;
  jump: () => void;
};

export function useFollowBottom<T>(channelId: number, list: RefObject<FlashListRef<T> | null>, newest: string, reduceMotion: boolean, startsAtBottom: boolean): FollowBottom {
  const atBottom = useRef(startsAtBottom);
  const held = useRef(false);
  const gliding = useRef(false);
  const measured = useRef(false);
  const frame = useRef(0);
  const glide = useRef(false);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastNewest = useRef(newest);
  const [away, setAway] = useState(!startsAtBottom);
  const [far, setFar] = useState(false);
  const farNow = useRef(false);

  const setAt = useCallback(
    (at: boolean) => {
      if (atBottom.current === at) return;
      atBottom.current = at;
      setAway(!at);
      setThreadAtBottom(channelId, at);
    },
    [channelId],
  );

  const stopGlide = useCallback(() => {
    gliding.current = false;
    if (settle.current) clearTimeout(settle.current);
    settle.current = null;
  }, []);

  const follow = useCallback(
    (animated: boolean) => {
      glide.current ||= animated;
      if (frame.current) return;
      frame.current = requestAnimationFrame(() => {
        frame.current = 0;
        const smooth = glide.current && !reduceMotion;
        glide.current = false;
        if (smooth) {
          gliding.current = true;
          if (settle.current) clearTimeout(settle.current);
          settle.current = setTimeout(() => {
            stopGlide();
            setAt(true);
          }, glideSettleMs);
        }
        void list.current?.scrollToEnd({ animated: smooth });
        if (!smooth) setAt(true);
      });
    },
    [list, reduceMotion, setAt, stopGlide],
  );

  useEffect(
    () => () => {
      if (frame.current) cancelAnimationFrame(frame.current);
      if (settle.current) clearTimeout(settle.current);
    },
    [],
  );

  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
      const gap = contentSize.height - layoutMeasurement.height - contentOffset.y;
      measured.current = true;
      const isFar = gap > layoutMeasurement.height;
      if (isFar !== farNow.current) {
        farNow.current = isFar;
        setFar(isFar);
      }
      if (gliding.current) {
        if (gap <= 1) {
          stopGlide();
          setAt(true);
        }
        return;
      }
      const place = placeAfterScroll({ at: atBottom.current, held: held.current }, gap);
      held.current = place.held;
      setAt(place.at);
    },
    [setAt, stopGlide],
  );

  const onHand = useCallback(() => {
    held.current = false;
    if (!gliding.current) return;
    stopGlide();
    setAway(!atBottom.current);
  }, [stopGlide]);

  const onContentSize = useCallback(() => {
    const grew = newest !== lastNewest.current;
    lastNewest.current = newest;
    if (atBottom.current || gliding.current) follow(grew);
  }, [follow, newest]);

  const onResize = useCallback(() => {
    if (atBottom.current && !gliding.current) follow(false);
  }, [follow]);

  const onFirstLook = useCallback(
    (lastRowShown: boolean) => {
      if (!measured.current && lastRowShown) setAt(true);
    },
    [setAt],
  );

  const leave = useCallback(() => {
    stopGlide();
    held.current = true;
    setAt(false);
  }, [setAt, stopGlide]);

  const jump = useCallback(() => {
    held.current = false;
    setAway(false);
    follow(true);
  }, [follow]);

  return { away, far, onScroll, onHand, onContentSize, onResize, onFirstLook, leave, jump };
}
