import kaitech from '../src/theme/kaitech.json';
import { colorsFor, contrast, corrections, type ColorName } from '../src/theme/tokens';

const design = kaitech.colors as Record<string, Record<string, string>>;
const modes = ['teduhLight', 'teduhDark', 'resmiLight', 'resmiDark'];
const schemes = [
  ['light', 'teduhLight'],
  ['dark', 'teduhDark'],
] as const;

describe('Kaitech design tokens', () => {
  test('the design collection carries every colour in all four modes, Resmi included as data', () => {
    expect(kaitech.modes.map((mode) => mode.key)).toEqual(modes);
    const missing = Object.entries(design).flatMap(([name, values]) => modes.filter((mode) => !/^#[0-9A-F]{6}([0-9A-F]{2})?$/.test(values[mode] ?? '')).map((mode) => `${name}.${mode}`));
    expect(missing).toEqual([]);
  });

  test.each(schemes)('%s: every app colour the design also names is the Teduh value, apart from the listed corrections', (scheme, mode) => {
    const app = colorsFor(scheme);
    const differing = (Object.keys(app) as ColorName[])
      .filter((name) => name in design)
      .filter((name) => app[name] !== (corrections as Record<string, Record<string, string>>)[name]?.[scheme] && app[name] !== design[name][mode]);
    expect(differing).toEqual([]);
    const corrected = Object.entries(corrections).filter(([, by]) => scheme in by).map(([name]) => name as ColorName);
    for (const name of corrected) expect(app[name]).not.toBe(design[name][mode]);
  });

  test('a correction exists only where the design value misses its contrast and the corrected one reaches it', () => {
    const dark = colorsFor('dark');
    expect(contrast(design.inkFaint.teduhDark, dark.select)).toBeLessThan(4.5);
    expect(contrast(dark.inkFaint, dark.select)).toBeGreaterThanOrEqual(4.5);
  });

  test('anything drawn on a danger fill uses onDanger, which reaches 4.5:1 in both modes', () => {
    for (const scheme of ['light', 'dark'] as const) {
      const colors = colorsFor(scheme);
      expect(contrast(colors.onDanger, colors.danger)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
