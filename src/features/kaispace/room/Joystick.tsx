import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { radius, stroke, useTheme } from '../../../theme';
import { Icon } from '../../../ui/icons';

export const joystickSize = 132;
const knobSize = 56;
const reach = (joystickSize - knobSize) / 2;

export const Joystick = memo(function Joystick({
  dx,
  dy,
  held,
  running,
  wake,
  label,
}: {
  dx: SharedValue<number>;
  dy: SharedValue<number>;
  held: SharedValue<boolean>;
  running: SharedValue<boolean>;
  wake: () => void;
  label: string;
}) {
  const { colors } = useTheme();
  const pan = usePanGesture({
    minDistance: 0,
    onBegin: () => {
      'worklet';
      held.set(true);
      if (!running.get()) {
        running.set(true);
        scheduleOnRN(wake);
      }
    },
    onUpdate: (event) => {
      'worklet';
      const length = Math.hypot(event.translationX, event.translationY);
      const scale = length > reach ? reach / length : 1;
      dx.set((event.translationX * scale) / reach);
      dy.set((event.translationY * scale) / reach);
    },
    onFinalize: () => {
      'worklet';
      held.set(false);
      dx.set(0);
      dy.set(0);
    },
  });
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: dx.get() * reach }, { translateY: dy.get() * reach }] }));
  return (
    <GestureDetector gesture={pan}>
      <View style={[styles.base, { backgroundColor: colors.surface, borderColor: colors.lineStrong }]} accessibilityLabel={label} testID="kaispace-joystick">
        <Animated.View style={[styles.knob, { backgroundColor: colors.primary }, knob]}>
          <Icon name="joystick" size={24} color={colors.onPrimary} />
        </Animated.View>
      </View>
    </GestureDetector>
  );
});

const styles = StyleSheet.create({
  base: { width: joystickSize, height: joystickSize, borderRadius: radius.pill, borderWidth: stroke.thin, alignItems: 'center', justifyContent: 'center' },
  knob: { width: knobSize, height: knobSize, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
