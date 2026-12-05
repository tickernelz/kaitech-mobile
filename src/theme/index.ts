import { useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { materialColors, type MaterialColors } from './material';
import { colorsFor, type Colors, type Scheme } from './tokens';

export { avatarTint, blend, brandGradient, contrast, disabledOpacity, elevation, radius, shadow, space, stroke, touch, type } from './tokens';
export type { Colors, Scheme } from './tokens';
export { materialColors, seedColor, type MaterialColors, type MaterialRole } from './material';

export function useTheme(): { scheme: Scheme; colors: Colors; material: MaterialColors } {
  const scheme: Scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  return useMemo(() => ({ scheme, colors: colorsFor(scheme), material: materialColors(scheme) }), [scheme]);
}
