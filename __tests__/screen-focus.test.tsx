import { act, render, screen } from '@testing-library/react-native';
import { NavigationContext } from 'expo-router/build/react-navigation/core/NavigationContext';
import type { ReactNode } from 'react';
import { Text } from 'react-native';
import { useScreenFocused } from '../src/layout/screenFocus';

function Shown() {
  return <Text testID="focused">{String(useScreenFocused())}</Text>;
}

function fakeScreen(focused: boolean) {
  const listeners: Record<string, (() => void)[]> = { focus: [], blur: [] };
  const navigation = {
    isFocused: () => focused,
    addListener: (event: 'focus' | 'blur', listener: () => void) => {
      listeners[event].push(listener);
      return () => (listeners[event] = listeners[event].filter((item) => item !== listener));
    },
  };
  const emit = async (event: 'focus' | 'blur') => {
    focused = event === 'focus';
    await act(async () => listeners[event].forEach((listener) => listener()));
  };
  const wrap = (children: ReactNode) => <NavigationContext.Provider value={navigation as never}>{children}</NavigationContext.Provider>;
  return { emit, wrap, listeners };
}

test('outside a navigator, such as the chat bubble, a view counts as focused', async () => {
  await render(<Shown />);
  expect(screen.getByTestId('focused').props.children).toBe('true');
});

test('follows the focus of the screen it belongs to and stops listening when it unmounts', async () => {
  const route = fakeScreen(true);
  const view = await render(route.wrap(<Shown />));
  expect(screen.getByTestId('focused').props.children).toBe('true');
  await route.emit('blur');
  expect(screen.getByTestId('focused').props.children).toBe('false');
  await route.emit('focus');
  expect(screen.getByTestId('focused').props.children).toBe('true');
  await view.unmount();
  expect(route.listeners.focus).toHaveLength(0);
  expect(route.listeners.blur).toHaveLength(0);
});

test('a view mounted on a screen that is already covered starts unfocused', async () => {
  const route = fakeScreen(false);
  await render(route.wrap(<Shown />));
  expect(screen.getByTestId('focused').props.children).toBe('false');
});
