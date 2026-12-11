import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { PixelRatio, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { space } from '../../../theme';
import { useReduceMotion } from '../../../theme/reduceMotion';
import { Pressable } from '../../../ui/Pressable';
import { Text } from '../../../ui/Text';
import { FoldContext, FoldLinesContext, FoldScrollContext, type FoldLines, type FoldProbe } from './foldProbe';
import { LIST_SHARE, SLACK, foldLines, holdBottom, knownCut, knownLines, textKey, mayFold, pickCut, rememberCut, setFolded, setFoldOpen, shouldFold, useFoldOpen } from '../fold';

const REVEAL_MS = 160;
const TOGGLE_LINE = 20;
const TOGGLE_REACH = 12;
const WAIT_FRAMES = 10;

type Measured = { getBoundingClientRect?: () => { top: number } } | null;
type Line = { y: number; height: number };

function topOf(node: unknown): number {
  return (node as Measured)?.getBoundingClientRect?.().top ?? 0;
}

type Probes = { signature: string; waited: number; frame: number; texts: Map<string, { node: unknown; lines: Line[] }>; atoms: Map<string, { node: unknown; height: number }> };

function emptyProbes(signature: string): Probes {
  return { signature, waited: 0, frame: 0, texts: new Map(), atoms: new Map() };
}

export function Fold({
  foldKey,
  text,
  base,
  line,
  fill,
  children,
}: {
  foldKey: string;
  text: string;
  base: number;
  line: number;
  fill: string;
  children: ReactNode;
}) {
  const { t } = useTranslation('chat');
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const scroll = useContext(FoldScrollContext);
  const open = useFoldOpen(foldKey);
  const candidate = mayFold(text, base);
  const scale = PixelRatio.getFontScale();
  const lineHeight = line * scale;
  const lines = foldLines(lineHeight, height * LIST_SHARE, base);
  const textSignature = useMemo(() => textKey(text), [text]);
  const signature = `${Math.round(width)}|${scale}|${base}|${line}|${textSignature}`;
  const known = candidate ? knownCut(signature) : null;
  const [gaveUp, setGaveUp] = useState<string | null>(null);
  const measuring = known === undefined && gaveUp !== signature;
  const [, redraw] = useReducer((count: number) => count + 1, 0);
  const [revealing, setRevealing] = useState<string | null>(null);
  const box = useRef<ComponentRef<typeof View>>(null);
  const probes = useRef(emptyProbes(signature));
  const settleLater = useRef<() => void>(() => undefined);
  const mounted = useRef(true);

  useEffect(() => {
    if (known !== undefined) setFolded(foldKey, known !== null);
  }, [foldKey, known]);

  useEffect(
    () => () => {
      mounted.current = false;
      if (probes.current.frame) cancelAnimationFrame(probes.current.frame);
    },
    [],
  );

  const settle = useCallback(() => {
    if (!mounted.current) return;
    const probe = probes.current;
    probe.frame = 0;
    if (probe.signature !== signature) return;
    if (!probe.texts.size && probe.waited < WAIT_FRAMES) {
      probe.waited += 1;
      probe.frame = requestAnimationFrame(() => settleLater.current());
      return;
    }
    if (!probe.texts.size && !probe.atoms.size) {
      setGaveUp(signature);
      return;
    }
    const top = topOf(box.current);
    const candidates: number[] = [];
    const placed: [string, number, Line[]][] = [];
    probe.texts.forEach(({ node, lines: shown }, key) => {
      const offset = topOf(node) - top;
      placed.push([key, offset, shown]);
      for (const one of shown) candidates.push(offset + one.y + one.height);
    });
    probe.atoms.forEach(({ node, height: tall }) => {
      const offset = topOf(node) - top;
      candidates.push(offset, offset + tall);
    });
    const limit = lines * lineHeight;
    const cut = shouldFold(Math.max(...candidates), lines, lineHeight) ? (pickCut(candidates, limit) ?? Math.floor(limit / lineHeight) * lineHeight) : null;
    const kept = cut === null ? undefined : new Map(placed.map(([key, offset, shown]) => [key, shown.filter((one) => offset + one.y < cut).length + 1]));
    rememberCut(signature, cut, kept);
    setFolded(foldKey, cut !== null);
    redraw();
  }, [foldKey, lineHeight, lines, signature]);

  useLayoutEffect(() => {
    settleLater.current = settle;
  }, [settle]);

  const current = useCallback(() => {
    if (probes.current.signature !== signature) {
      if (probes.current.frame) cancelAnimationFrame(probes.current.frame);
      probes.current = emptyProbes(signature);
    }
    return probes.current;
  }, [signature]);

  useLayoutEffect(() => {
    if (!candidate || !measuring) return;
    const probe = current();
    if (!probe.frame) probe.frame = requestAnimationFrame(() => settleLater.current());
  }, [candidate, current, measuring]);

  const probe = useMemo<FoldProbe>(() => {
    const later = (probe: Probes) => {
      if (!probe.frame) probe.frame = requestAnimationFrame(() => settleLater.current());
    };
    return {
      text: (key) => (event) => {
        const probe = current();
        probe.texts.set(key, { node: event.currentTarget, lines: event.nativeEvent.lines });
        later(probe);
      },
      atom: (key) => (event) => {
        const probe = current();
        probe.atoms.set(key, { node: event.currentTarget, height: event.nativeEvent.layout.height });
        later(probe);
      },
    };
  }, [current]);

  const kept = known === null || known === undefined ? undefined : knownLines(signature);
  const keep = useMemo<FoldLines | null>(() => (kept ? (key) => kept.get(key) : null), [kept]);

  const revealed = useCallback(() => setRevealing(null), []);

  const toggle = useCallback(() => {
    const opening = !open;
    const before = topOf(box.current);
    scroll?.holdEnd();
    holdBottom();
    setFoldOpen(foldKey, opening);
    if (opening) {
      if (!reduceMotion) setRevealing(foldKey);
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const moved = topOf(box.current) - before;
          if (Math.abs(moved) >= 1) scroll?.scrollBy(moved);
        }),
      );
      return;
    }
    requestAnimationFrame(() => {
      const listTop = scroll?.listTop();
      if (listTop === null || listTop === undefined) return;
      const start = topOf(box.current) - space.xxxl;
      if (start < listTop) scroll?.scrollBy(start - listTop);
    });
  }, [foldKey, open, reduceMotion, scroll]);

  if (!candidate) return <>{children}</>;
  const cut = known ?? null;
  const shut = !open && (measuring || cut !== null);
  const clip = shut ? { maxHeight: measuring ? (lines + SLACK) * lineHeight : (cut as number), overflow: 'hidden' as const } : undefined;
  return (
    <>
      <View ref={box} style={clip} collapsable={false} testID={`fold-box-${foldKey}`}>
        <FoldContext.Provider value={measuring ? probe : null}>
          <FoldLinesContext.Provider value={shut && !measuring ? keep : null}>{children}</FoldLinesContext.Provider>
        </FoldContext.Provider>
        {revealing === foldKey && cut !== null && open ? <Reveal top={cut} fill={fill} onDone={revealed} /> : null}
      </View>
      {cut !== null && !measuring ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={toggle}
          hitSlop={{ top: TOGGLE_REACH, bottom: TOGGLE_REACH, left: 0, right: space.sm }}
          style={styles.toggle}
          testID={`fold-${foldKey}`}>
          <Text variant="callout" tone="link" style={styles.label}>
            {open ? t('thread.showLess') : t('thread.readMore')}
          </Text>
        </Pressable>
      ) : null}
    </>
  );
}

function Reveal({ top, fill, onDone }: { top: number; fill: string; onDone: () => void }) {
  const cover = useSharedValue(1);
  useEffect(() => {
    cover.value = withTiming(0, { duration: REVEAL_MS, easing: Easing.bezier(0.25, 1, 0.5, 1) });
    const done = setTimeout(onDone, REVEAL_MS);
    return () => clearTimeout(done);
  }, [cover, onDone]);
  const faded = useAnimatedStyle(() => ({ opacity: cover.value }));
  return (
    <Animated.View
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[styles.reveal, { top, backgroundColor: fill }, faded]}
      testID="fold-reveal"
    />
  );
}

const styles = StyleSheet.create({
  toggle: { alignSelf: 'flex-start', minHeight: TOGGLE_LINE, justifyContent: 'center', paddingRight: space.sm },
  label: { fontWeight: '600' },
  reveal: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
