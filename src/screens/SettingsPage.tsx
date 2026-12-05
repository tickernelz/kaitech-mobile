import type { ReactNode } from 'react';
import { space } from '../theme';
import { PushHeader } from '../ui/PushHeader';
import { Screen } from '../ui/Screen';

const roomy = { paddingBottom: space.xxxl, gap: space.xl };
const dense = { paddingBottom: space.xxxl, gap: space.md, paddingHorizontal: space.lg, paddingTop: space.md };

export function SettingsPage({ title, children, testID, compact = false }: { title: string; children: ReactNode; testID: string; compact?: boolean }) {
  return (
    <Screen scroll testID={testID} contentStyle={compact ? dense : roomy} header={<PushHeader title={title} />}>
      {children}
    </Screen>
  );
}
