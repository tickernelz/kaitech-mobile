import { render } from '@testing-library/react-native';
import type { ReactNode } from 'react';

let mockReduce = false;
const mockOptions: { animation?: string }[] = [];

jest.mock('expo-router', () => {
  function Stack({ screenOptions, children }: { screenOptions: { animation?: string }; children?: ReactNode }) {
    mockOptions.push(screenOptions);
    return children ?? null;
  }
  Stack.Screen = function Screen() {
    return null;
  };
  return { Stack };
});
jest.mock('../src/theme/reduceMotion', () => ({ useReduceMotion: () => mockReduce }));
jest.mock('../src/screens/Gate', () => ({ TeamOnly: ({ children }: { children: ReactNode }) => children }));
jest.mock('../src/ui/Dialog', () => ({ DialogLayer: () => null }));
jest.mock('../src/layout/RailFrame', () => ({ RailFrame: ({ children }: { children: ReactNode }) => children }));

const layouts = {
  mom: () => require('../src/app/mom/_layout').default,
  program: () => require('../src/app/program/_layout').default,
  settings: () => require('../src/app/settings/_layout').default,
};

describe.each(Object.entries(layouts))('%s stack', (_, load) => {
  beforeEach(() => {
    mockOptions.length = 0;
  });

  it('pushes without animation when Reduce Motion is on', async () => {
    mockReduce = true;
    const Layout = load();
    await render(<Layout />);
    expect(mockOptions.at(-1)?.animation).toBe('none');
  });

  it('keeps the platform push animation when Reduce Motion is off', async () => {
    mockReduce = false;
    const Layout = load();
    await render(<Layout />);
    expect(mockOptions.at(-1)?.animation).toBeUndefined();
  });
});
