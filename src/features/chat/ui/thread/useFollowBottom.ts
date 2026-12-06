import type { FlashListRef } from '@shopify/flash-list';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { setThreadAtBottom } from '../../chat';
import { glidesTo, placeAfterScroll } from '../../bottom';
import type { EndScroller } from '../../fold';

const glideSettleMs = 700;
const momentumWaitMs = 2000;

function endOf<T>(list: FlashListRef<T> | null): EndScroller | null {
  return (list?.getNativeScrollRef() as EndScroller | null | undefined) ?? null;
}

export type FollowBottom = {
  away: boolean;
  far: boolean;
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onHand: () => void;
  onDragEnd: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onMomentumEnd: () => void;
  onContentSize: () => void;
  onResize: () => void;
  onFirstLook: (lastRowShown: boolean) => void;
  leave: () => void;
  jump: () => void;
};

export function useFollowBottom<T>(channelId: number, list: RefObject<FlashListRef<T> | null>, newest: string, reduceMotion: boolean, startsAtBottom: boolean): FollowBottom {
  const atBottom = useRef(startsAtBottom);
  const held = useRef(!startsAtBottom);
  const gliding = useRef(false);
  const frame = useRef(0);
  const recheck = useRef(0);
  const glide = useRef(false);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chasing = useRef(false);
  const chase = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragging = useRef(false);
  const letGo = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastNewest = useRef(newest);
  const lastArrival = useRef<number | null>(null);
  const [away, setAway] = useState(!startsAtBottom);
  const [far, setFar] = useState(false);
  const farNow = useRef(false);
  const lastY = useRef(0);
  const lastHeight = useRef<number | null>(null);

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

  const endChase = useCallback(() => {
    chasing.current = false;
    if (chase.current) clearTimeout(chase.current);
    chase.current = null;
  }, []);

  const follow = useCallback(
    (animated: boolean) => {
      if (!dragging.current) {
        chasing.current = true;
        if (chase.current) clearTimeout(chase.current);
        chase.current = setTimeout(endChase, glideSettleMs);
      }
      glide.current ||= animated;
      if (frame.current) return;
      frame.current = requestAnimationFrame(() => {
        frame.current = 0;
        const smooth = glide.current && !reduceMotion && !dragging.current;
        glide.current = false;
        if (smooth) {
          gliding.current = true;
          if (settle.current) clearTimeout(settle.current);
          settle.current = setTimeout(() => {
            stopGlide();
            setAt(true);
            if (!dragging.current) endOf(list.current)?.scrollToEnd({ animated: false });
          }, glideSettleMs);
        }
        endOf(list.current)?.scrollToEnd({ animated: smooth });
        if (smooth) return;
        setAt(true);
        if (recheck.current) cancelAnimationFrame(recheck.current);
        recheck.current = requestAnimationFrame(() => {
          recheck.current = 0;
          if (atBottom.current && !dragging.current && !gliding.current) endOf(list.current)?.scrollToEnd({ animated: false });
        });
      });
    },
    [endChase, list, reduceMotion, setAt, stopGlide],
  );

  useEffect(
    () => () => {
      if (frame.current) cancelAnimationFrame(frame.current);
      if (recheck.current) cancelAnimationFrame(recheck.current);
      if (settle.current) clearTimeout(settle.current);
      if (chase.current) clearTimeout(chase.current);
      if (letGo.current) clearTimeout(letGo.current);
    },
    [],
  );

  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
      const gap = contentSize.height - layoutMeasurement.height - contentOffset.y;
      const beforeHeight = lastHeight.current;
      const beforeY = lastY.current;
      lastY.current = contentOffset.y;
      lastHeight.current = contentSize.height;
      const grew = beforeHeight !== null && contentSize.height > beforeHeight;
      const onlyGrew = grew && contentOffset.y >= beforeY;
      const isFar = gap > layoutMeasurement.height;
      if (isFar !== farNow.current) {
        farNow.current = isFar;
        setFar(isFar);
      }
      if (gliding.current) {
        if (gap <= 1) {
          stopGlide();
          endChase();
          setAt(true);
        } else if (grew && !dragging.current) follow(true);
        return;
      }
      if (chasing.current) {
        if (gap <= 1) endChase();
        else if (grew) follow(false);
        return;
      }
      if (onlyGrew && atBottom.current) {
        if (gap > 1) follow(false);
        return;
      }
      const place = placeAfterScroll({ at: atBottom.current, held: held.current }, gap);
      held.current = place.held;
      setAt(place.at);
    },
    [endChase, follow, setAt, stopGlide],
  );

  const releaseHand = useCallback(() => {
    dragging.current = false;
    if (letGo.current) clearTimeout(letGo.current);
    letGo.current = null;
  }, []);

  const onHand = useCallback(() => {
    endChase();
    releaseHand();
    dragging.current = true;
    held.current = false;
    if (!gliding.current) return;
    stopGlide();
    setAway(!atBottom.current);
  }, [endChase, releaseHand, stopGlide]);

  const onDragEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (!event.nativeEvent.velocity?.y) {
        releaseHand();
        return;
      }
      if (letGo.current) clearTimeout(letGo.current);
      letGo.current = setTimeout(releaseHand, momentumWaitMs);
    },
    [releaseHand],
  );

  const onContentSize = useCallback(() => {
    const grew = newest !== lastNewest.current;
    lastNewest.current = newest;
    if (!atBottom.current && !gliding.current) return;
    if (!grew) {
      follow(false);
      return;
    }
    const now = Date.now();
    const glides = glidesTo(lastArrival.current, now);
    lastArrival.current = now;
    if (!glides) glide.current = false;
    follow(glides);
  }, [follow, newest]);

  const onResize = useCallback(() => {
    if (atBottom.current && !gliding.current) follow(false);
  }, [follow]);

  const onFirstLook = useCallback(
    (lastRowShown: boolean) => {
      held.current = false;
      if (lastRowShown) setAt(true);
    },
    [setAt],
  );

  const leave = useCallback(() => {
    stopGlide();
    endChase();
    held.current = true;
    setAt(false);
  }, [endChase, setAt, stopGlide]);

  const jump = useCallback(() => {
    held.current = false;
    setAway(false);
    follow(true);
  }, [follow]);

  return { away, far, onScroll, onHand, onDragEnd, onMomentumEnd: releaseHand, onContentSize, onResize, onFirstLook, leave, jump };
}
