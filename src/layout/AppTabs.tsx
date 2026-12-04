import { isLiquidGlassAvailable } from 'expo-glass-effect';
import { BarTabs } from './BarTabs';
import { GlassTabs } from './GlassTabs';

export function AppTabs() {
  return isLiquidGlassAvailable() ? <GlassTabs /> : <BarTabs />;
}
