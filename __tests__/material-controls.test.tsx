import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: { View },
    Easing: { bezier: () => () => 0 },
    useReducedMotion: () => true,
    useSharedValue: (value: number) => {
      let current = value;
      return { get: () => current, set: (next: number) => (current = next) };
    },
    useAnimatedStyle: (style: () => object) => style(),
    withSpring: (value: unknown) => value,
    withTiming: (value: unknown) => value,
    interpolate: (value: number, input: number[], output: number[]) => output[0] + ((value - input[0]) / (input[1] - input[0])) * (output[1] - output[0]),
  };
});
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null, setItemSync: () => undefined, removeItemSync: () => undefined }));

require('../src/i18n');
const { Button } = require('../src/ui/Button') as typeof import('../src/ui/Button');
const { TextField } = require('../src/ui/TextField') as typeof import('../src/ui/TextField');
const { Fab } = require('../src/ui/Fab') as typeof import('../src/ui/Fab');
const { switchLook } = require('../src/ui/Switch.android') as typeof import('../src/ui/Switch.android');
const { contrast, materialColors } = require('../src/theme') as typeof import('../src/theme');
const { colorsFor } = require('../src/theme/tokens') as typeof import('../src/theme/tokens');
const { Pressable: RipplePressable, stateLayerInk } = require('../src/ui/Pressable.android') as typeof import('../src/ui/Pressable.android');

function labelLift(text: string): number {
  let node = screen.getByText(text).parent;
  while (node) {
    const style = StyleSheet.flatten(node.props.style) as { transform?: { translateY?: number }[] } | undefined;
    const lift = style?.transform?.find((step) => step.translateY !== undefined)?.translateY;
    if (lift !== undefined) return lift;
    node = node.parent;
  }
  return NaN;
}

describe('the shared button', () => {
  test('a press reaches the handler once and the press callbacks still run', async () => {
    const onPress = jest.fn();
    const onPressIn = jest.fn();
    await render(<Button label="Save" onPress={onPress} onPressIn={onPressIn} testID="save" />);
    await act(async () => fireEvent(screen.getByTestId('save'), 'pressIn'));
    await act(async () => fireEvent.press(screen.getByTestId('save')));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onPressIn).toHaveBeenCalledTimes(1);
  });

  test('busy shows progress, announces it and ignores presses', async () => {
    const onPress = jest.fn();
    await render(<Button label="Save" busy onPress={onPress} testID="save" />);
    const button = screen.getByTestId('save');
    expect(button.props.accessibilityState).toEqual({ disabled: true, busy: true });
    expect(screen.queryByText('Save')).toBeNull();
    await act(async () => fireEvent.press(button));
    expect(onPress).not.toHaveBeenCalled();
  });

  test('disabled ignores presses and keeps its shape and colour at 0.38 opacity', async () => {
    const onPress = jest.fn();
    await render(<Button label="Save" disabled onPress={onPress} testID="save" />);
    await act(async () => fireEvent.press(screen.getByTestId('save')));
    expect(onPress).not.toHaveBeenCalled();
    let node = screen.getByTestId('save').parent;
    while (node && StyleSheet.flatten(node.props.style)?.opacity === undefined) node = node.parent;
    expect(StyleSheet.flatten(node?.props.style)).toMatchObject({ backgroundColor: colorsFor('light').primary, opacity: 0.38 });
    expect(StyleSheet.flatten(screen.getByText('Save').props.style).color).toBe(materialColors('light').onPrimary);
  });
});

describe('Android Material 3 switch', () => {
  test.each(['light', 'dark'] as const)('in %s every thumb reaches 3:1 against its track and the card it sits on', (scheme) => {
    const material = materialColors(scheme);
    const look = switchLook(material);
    for (const ground of [look.off.track, material.surface]) expect(contrast(look.off.thumb, ground)).toBeGreaterThanOrEqual(3);
    expect(contrast(look.off.edge, material.surface)).toBeGreaterThanOrEqual(3);
    expect(contrast(look.on.thumb, look.on.track)).toBeGreaterThanOrEqual(3);
    expect(contrast(look.on.track, material.surface)).toBeGreaterThanOrEqual(3);
  });
});

describe('Android pressables', () => {
  test('every pressable gets the M3 ripple unless it chose its own', async () => {
    const drawn: Record<string, { props: { android_ripple?: unknown } }> = {};
    function Probe(props: Parameters<typeof RipplePressable>[0] & { name: string }) {
      const { name, ...rest } = props;
      drawn[name] = RipplePressable(rest) as { props: { android_ripple?: unknown } };
      return null;
    }
    await render(
      <>
        <Probe name="plain" onPress={() => undefined} />
        <Probe name="own" android_ripple={{ color: '#FF0000' }} onPress={() => undefined} />
      </>,
    );
    expect(drawn.plain.props.android_ripple).toEqual({ color: '#2A21341A' });
    expect(drawn.own.props.android_ripple).toEqual({ color: '#FF0000' });
  });

  test('with the default ripple the pressed styling is dropped, so a press shows one state layer; a caller with its own ripple keeps it', async () => {
    const drawn: Record<string, { props: { style: (state: { pressed: boolean; hovered: boolean }) => unknown } }> = {};
    const tinted = ({ pressed }: { pressed: boolean }) => ({ backgroundColor: pressed ? 'grey' : 'white' });
    function Probe(props: Parameters<typeof RipplePressable>[0] & { name: string }) {
      const { name, ...rest } = props;
      drawn[name] = RipplePressable(rest) as (typeof drawn)[string];
      return null;
    }
    await render(
      <>
        <Probe name="plain" style={tinted} onPress={() => undefined} />
        <Probe name="own" style={tinted} android_ripple={{ color: '#FF0000' }} onPress={() => undefined} />
      </>,
    );
    expect(drawn.plain.props.style({ pressed: true, hovered: false })).toEqual({ backgroundColor: 'white' });
    expect(drawn.own.props.style({ pressed: true, hovered: false })).toEqual({ backgroundColor: 'grey' });
  });

  test('a rounded pressable limits its ripple to a circle that fits its shape, so a circle or pill never lights up a square', async () => {
    type Drawn = { props: { android_ripple?: unknown; style: unknown } };
    const drawn: Record<string, Drawn> = {};
    function Probe(props: Parameters<typeof RipplePressable>[0] & { name: string }) {
      const { name, ...rest } = props;
      drawn[name] = RipplePressable(rest) as Drawn;
      return null;
    }
    await render(
      <>
        <Probe name="circle" style={{ width: 44, height: 44, borderRadius: 999 }} onPress={() => undefined} />
        <Probe name="pill" style={({ pressed }) => ({ minHeight: 36, borderRadius: 999, backgroundColor: pressed ? 'grey' : '#441D65' })} onPress={() => undefined} />
        <Probe name="card" style={{ borderTopLeftRadius: 16 }} onPress={() => undefined} />
        <Probe name="wide" style={{ width: 260, minHeight: 40, borderRadius: 12 }} onPress={() => undefined} />
        <Probe name="square" style={{ width: 44, height: 44 }} onPress={() => undefined} />
        <Probe name="shadowed" style={{ shadowRadius: 16, borderRadius: 0 }} onPress={() => undefined} />
      </>,
    );
    expect(drawn.circle.props.android_ripple).toEqual({ color: '#2A21341A', radius: 22 });
    expect(drawn.pill.props.android_ripple).toEqual({ color: '#E4DFEA1A', radius: 18 });
    expect(drawn.card.props.android_ripple).toEqual({ color: '#2A21341A', radius: 24 });
    expect(drawn.wide.props.android_ripple).toEqual({ color: '#2A21341A', radius: 20 });
    expect(drawn.square.props.android_ripple).toEqual({ color: '#2A21341A' });
    expect(drawn.shadowed.props.android_ripple).toEqual({ color: '#2A21341A' });
    for (const name of ['circle', 'card', 'square']) expect(StyleSheet.flatten(drawn[name].props.style as object)).not.toHaveProperty('overflow');
  });
});

describe('Android state layer colour', () => {
  test('the pressed layer takes the content colour of its container, as M3 asks', () => {
    expect(stateLayerInk('#441D65', '#151418')).toBe('#E4DFEA');
    expect(stateLayerInk('#B91C1E', '#151418')).toBe('#E4DFEA');
    expect(stateLayerInk('#FFFFFF', '#E4DFEA')).toBe('#2A2134');
    expect(stateLayerInk('#EDE7F5', '#E4DFEA')).toBe('#2A2134');
  });

  test('no container, a see-through one or a named colour keeps the theme colour', () => {
    expect(stateLayerInk(undefined, '#151418')).toBe('#151418');
    expect(stateLayerInk('transparent', '#151418')).toBe('#151418');
    expect(stateLayerInk('#00000040', '#151418')).toBe('#151418');
  });

  test('a filled button gets a light ripple on its resting colour', async () => {
    const drawn: Record<string, { props: { android_ripple?: { color: string } } }> = {};
    function Probe(props: Parameters<typeof RipplePressable>[0] & { name: string }) {
      const { name, ...rest } = props;
      drawn[name] = RipplePressable(rest) as (typeof drawn)[string];
      return null;
    }
    await render(
      <>
        <Probe name="filled" style={({ pressed }) => ({ backgroundColor: pressed ? '#2F1447' : '#441D65' })} onPress={() => undefined} />
        <Probe name="plain" style={{ padding: 4 }} onPress={() => undefined} />
      </>,
    );
    expect(drawn.filled.props.android_ripple).toEqual({ color: '#E4DFEA1A' });
    expect(drawn.plain.props.android_ripple).toEqual({ color: '#2A21341A' });
  });
});

describe('Android Material 3 floating action button', () => {
  test('keeps its Maestro id and spoken label and runs the action', async () => {
    const onPress = jest.fn();
    await render(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 400, height: 800 }, insets: { top: 24, left: 0, right: 0, bottom: 16 } }}>
        <Fab icon="edit" label="New chat" onPress={onPress} testID="chat-new" />
      </SafeAreaProvider>,
    );
    const fab = screen.getByTestId('chat-new');
    expect(fab.props.accessibilityLabel).toBe('New chat');
    await act(async () => fireEvent.press(fab));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('the shared filled text field', () => {
  test('the label sits above the value inside the field at the design insets: label at 10, value at 28, 14 left and 12 right', async () => {
    await render(<TextField label="Name" value="Ops" onChangeText={() => undefined} testID="name" />);
    const label = screen.getByText('Name');
    expect(label).toBeTruthy();
    const field = screen.getByTestId('name-field');
    expect(StyleSheet.flatten(field.props.style)).toMatchObject({ minHeight: 60, borderRadius: 10 });
    const input = screen.getByTestId('name');
    expect(StyleSheet.flatten(input.props.style)).toMatchObject({ minHeight: 58, paddingLeft: 13, paddingRight: 11, paddingTop: 27, fontSize: 15, lineHeight: 22 });
    expect(StyleSheet.flatten(label.props.style)).toMatchObject({ position: 'absolute', top: 9, left: 13 });
    expect(label.props.pointerEvents ?? 'none').toBe('none');
  });

  test('focus draws the primary edge and keeps the label visible', async () => {
    await render(<TextField label="Name" value="" onChangeText={() => undefined} testID="name" />);
    const edge = () => StyleSheet.flatten(screen.getByTestId('name-field').props.style).borderColor;
    expect(edge()).toBe(colorsFor('light').line);
    await act(async () => fireEvent(screen.getByTestId('name'), 'focus'));
    expect(edge()).toBe(colorsFor('light').focus);
    expect(screen.getByText('Name')).toBeTruthy();
    await act(async () => fireEvent(screen.getByTestId('name'), 'blur'));
    expect(edge()).toBe(colorsFor('light').line);
  });

  test('an error replaces the hint, reddens the edge and is announced', async () => {
    await render(<TextField label="Name" hint="Shown to the team" error="Name taken" value="x" testID="name" />);
    expect(screen.getByTestId('name-error').props.accessibilityRole).toBe('alert');
    expect(screen.queryByText('Shown to the team')).toBeNull();
    expect(StyleSheet.flatten(screen.getByTestId('name-field').props.style).borderColor).toBe(colorsFor('light').danger);
  });

  test('a hint shows under the field when there is no error', async () => {
    await render(<TextField label="Name" hint="Shown to the team" />);
    expect(screen.getByText('Shown to the team')).toBeTruthy();
  });
});
