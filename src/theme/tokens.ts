import { PixelRatio, Platform, StyleSheet, type TextStyle } from 'react-native';
import kaitech from './kaitech.json';

export type Scheme = 'light' | 'dark';

const design = kaitech.colors;

function teduh(name: keyof typeof design): readonly [string, string] {
  return [design[name].teduhLight, design[name].teduhDark];
}

export const corrections = { inkFaint: { dark: '#9D95A8' }, danger: { dark: '#D2332F' } } as const;

const pairs = {
  canvas: teduh('canvas'),
  surface: teduh('surface'),
  surface2: teduh('surface2'),
  line: teduh('line'),
  lineStrong: ['#C9C3D0', '#4A4356'],
  edge: ['#7F7788', '#8A8296'],
  ink: teduh('ink'),
  inkSoft: teduh('inkSoft'),
  inkFaint: [design.inkFaint.teduhLight, corrections.inkFaint.dark],
  primary: teduh('primary'),
  primaryPressed: ['#5A2C82', '#A98DC6'],
  onPrimary: teduh('onPrimary'),
  link: teduh('primary'),
  onFill: ['#FFFFFF', '#FFFFFF'],
  onDanger: teduh('onDanger'),
  select: teduh('select'),
  selectInk: teduh('selectInk'),
  focus: teduh('primaryDot'),
  ok: teduh('ok'),
  okInk: teduh('okInk'),
  okBand: teduh('okBand'),
  warnInk: teduh('warnInk'),
  warnBand: teduh('warnBand'),
  danger: [design.danger.teduhLight, corrections.danger.dark],
  dangerInk: teduh('dangerInk'),
  dangerBand: teduh('dangerBand'),
  neutralInk: teduh('neutralInk'),
  neutralBand: teduh('neutralBand'),
  spine: teduh('spine'),
  onSpine: teduh('onSpine'),
  spineSoft: teduh('spineSoft'),
  spineChip: teduh('spineChip'),
  kmark: teduh('kmark'),
  kmarkBg: teduh('kmarkBg'),
  infoInk: ['#225899', '#9DC7FE'],
  infoBand: ['#E4F0FF', '#16273A'],
  wordmark: ['#200C30', design.ink.teduhDark],
  scrim: teduh('scrim'),
  camera: teduh('camera'),
  stage: ['#000000', '#000000'],
  onStage: ['#FFFFFF', '#FFFFFF'],
  stageScrim: ['#0000008C', '#0000008C'],
} as const satisfies Record<string, readonly [string, string]>;

export type ColorName = keyof typeof pairs;
export type Colors = Record<ColorName, string>;

export const brandGradient = ['#441D65', '#FF5A5A'] as const;

export function colorsFor(scheme: Scheme): Colors {
  const index = scheme === 'dark' ? 1 : 0;
  return Object.fromEntries(Object.entries(pairs).map(([name, pair]) => [name, pair[index]])) as Colors;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const channel = parseInt(hex.slice(at, at + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export function blend(fill: string, opacity: number, base: string): string {
  const mixed = [1, 3, 5].map((at) => Math.round(parseInt(fill.slice(at, at + 2), 16) * opacity + parseInt(base.slice(at, at + 2), 16) * (1 - opacity)));
  return '#' + mixed.map((channel) => channel.toString(16).padStart(2, '0').toUpperCase()).join('');
}

export const avatarTints = [
  ['select', 'selectInk'],
  ['okBand', 'okInk'],
  ['warnBand', 'warnInk'],
  ['dangerBand', 'dangerInk'],
  ['neutralBand', 'neutralInk'],
] as const satisfies readonly (readonly [ColorName, ColorName])[];

export function avatarTint(seed: number, colors: Colors): { fill: string; ink: string } {
  const [fill, ink] = avatarTints[Math.abs(Math.trunc(seed)) % avatarTints.length];
  return { fill: colors[fill], ink: colors[ink] };
}

export const space = { x3: 3, xs: 4, x5: 5, x6: 6, sm: 8, x10: 10, md: 12, x14: 14, lg: 16, x18: 18, x20: 20, xl: 24, xxl: 32, xxxl: 40 } as const;

export const stroke = { hairline: StyleSheet.hairlineWidth, thin: PixelRatio.roundToNearestPixel(1) } as const;

export const disabledOpacity = 0.38;

export const radius = { sm: 6, md: 8, card: 10, field: 10, fab: 16, sheet: 28, pill: 999 } as const;

export const elevation = { flat: 0, raised: 1, floating: 3 } as const;

export const shadow = { fab: '0px 3px 10px 0px #11051B33', segment: '0px 1px 3px 0px #11051B1A' } as const;

export const touch = { min: 48 } as const;

type DesignText = (typeof kaitech.text)[keyof typeof kaitech.text];

const bundledFaces: Partial<Record<string, string>> = { '600': 'SemiBold', '700': 'Bold', '800': 'ExtraBold' };

function face({ fontWeight, fontSize, lineHeight }: DesignText): TextStyle & { fontSize: number; lineHeight: number } {
  const weight = fontWeight as NonNullable<TextStyle['fontWeight']>;
  const bundled = bundledFaces[fontWeight];
  const family: TextStyle = !bundled
    ? { fontWeight: weight }
    : Platform.OS === 'ios'
      ? { fontFamily: `PlusJakartaSans-${bundled}` }
      : { fontFamily: 'Plus Jakarta Sans', fontWeight: weight };
  return { ...family, fontSize, lineHeight };
}

const text = kaitech.text;

export const type = {
  timer: face(text.timer),
  display: face(text.stat),
  hero: face(text.hero),
  title: face(text.bar),
  headline: face(text.title),
  row: face(text.row),
  body: face(text.body),
  bodyStrong: face(text.bodyM),
  button: face(text.label),
  callout: face(text.small),
  footnote: face(text.meta),
  label: face(text.cap),
} satisfies Record<string, TextStyle>;
