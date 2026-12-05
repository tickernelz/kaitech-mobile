import { avatarTint, avatarTints, colorsFor, type ColorName, type Scheme } from '../src/theme/tokens';
import { series, seriesColor } from '../src/features/discovery/kt/ui';

function channel(value: number) {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((at) => channel(parseInt(hex.slice(at, at + 2), 16)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const text: [ColorName, ColorName[]][] = [
  ['ink', ['canvas', 'surface', 'surface2', 'select']],
  ['inkSoft', ['canvas', 'surface', 'surface2', 'select']],
  ['inkFaint', ['canvas', 'surface', 'surface2', 'select']],
  ['selectInk', ['select', 'surface', 'surface2', 'canvas']],
  ['onPrimary', ['primary', 'primaryPressed']],
  ['link', ['canvas', 'surface', 'surface2', 'select']],
  ['okInk', ['okBand', 'surface']],
  ['warnInk', ['warnBand', 'surface']],
  ['dangerInk', ['dangerBand', 'surface']],
  ['infoInk', ['infoBand', 'surface']],
  ['onStage', ['stage']],
  ['onDanger', ['dangerInk', 'danger']],
];

const controls: [ColorName, ColorName[]][] = [
  ['primary', ['canvas', 'surface', 'surface2', 'select']],
  ['edge', ['canvas', 'surface']],
  ['focus', ['canvas', 'surface', 'surface2', 'select']],
  ['danger', ['surface', 'onDanger']],
];

describe.each<Scheme>(['light', 'dark'])('%s palette', (scheme) => {
  const colors = colorsFor(scheme);

  it.each(text)('%s text reaches 4.5:1', (fg, backgrounds) => {
    expect(backgrounds.filter((bg) => contrast(colors[fg], colors[bg]) < 4.5)).toEqual([]);
  });

  it.each(controls)('%s controls reach 3:1', (fg, backgrounds) => {
    expect(backgrounds.filter((bg) => contrast(colors[fg], colors[bg]) < 3)).toEqual([]);
  });

  it('keeps surfaces to a faint tint, so content carries the colour', () => {
    const spread = (hex: string) => {
      const rgb = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
      return Math.max(...rgb) - Math.min(...rgb);
    };
    for (const name of ['canvas', 'surface', 'surface2', 'line', 'lineStrong'] as const) expect(spread(colors[name])).toBeLessThanOrEqual(20);
  });

  it('keeps every chart series at 3:1 on the surface', () => {
    expect(series.map((_, index) => seriesColor(index, scheme)).filter((ink) => contrast(ink, colors.surface) < 3)).toEqual([]);
  });
});

it.each(['android', 'ios'])('%s: every heatmap level keeps its number at 4.5:1 on canvas, surface and surface2', (os) => {
  jest.isolateModules(() => {
    const { Platform } = require('react-native') as typeof import('react-native');
    Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
    const theme = require('../src/theme/tokens') as typeof import('../src/theme/tokens');
    const { heatFill } = require('../src/features/discovery/kt/ui') as typeof import('../src/features/discovery/kt/ui');
    const failing = (['light', 'dark'] as const).flatMap((scheme) => {
      const colors = theme.colorsFor(scheme);
      return [0, 1, 2, 3, 4, 5].flatMap((level) => {
        const paint = heatFill(level, true, colors);
        return (['canvas', 'surface', 'surface2'] as const).filter((bg) => contrast(paint.ink, theme.blend(paint.fill, paint.opacity, colors[bg])) < 4.5).map((bg) => `${scheme} level ${level} on ${bg}`);
      });
    });
    expect(failing).toEqual([]);
  });
});

it.each(['light', 'dark'] as const)('puts avatar initials on every %s tint at 4.5:1', (scheme) => {
  const colors = colorsFor(scheme);
  expect(avatarTints.map((_, seed) => avatarTint(seed, colors)).filter(({ fill, ink }) => contrast(ink, fill) < 4.5)).toEqual([]);
});

it('gives one partner the same tint every time and spreads neighbours apart', () => {
  const colors = colorsFor('light');
  expect(avatarTint(7, colors)).toEqual(avatarTint(-7, colors));
  expect(avatarTint(7, colors)).toEqual(avatarTint(12, colors));
  expect(new Set([0, 1, 2, 3, 4].map((seed) => avatarTint(seed, colors).fill)).size).toBe(5);
});
