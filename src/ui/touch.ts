import { Platform, type Insets, type ViewStyle } from 'react-native';

export const touchTarget = 44;
export const platformReach = Platform.OS === 'android' ? 48 : 44;

export function shortfall(size: number, target: number = touchTarget): number {
  return Math.max(0, Math.ceil((target - size) / 2));
}

export function reach(height: number, width: number = touchTarget, target: number = touchTarget): Required<Insets> {
  return { top: shortfall(height, target), bottom: shortfall(height, target), left: shortfall(width, target), right: shortfall(width, target) };
}

export function reachBelow(height: number, above: number, target: number = touchTarget): Required<Insets> {
  return { top: above, bottom: Math.max(0, target - height - above), left: 0, right: 0 };
}

export function band(height: number, target: number = touchTarget): ViewStyle {
  return { paddingVertical: shortfall(height, target), marginVertical: -shortfall(height, target) };
}

export const chipHeight = 36;
export const chipSlop = reach(chipHeight);
export const chipBand = band(chipHeight);
export const chipRowGap = chipSlop.top + chipSlop.bottom;
