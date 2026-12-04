import type { ComponentRef, ReactNode, Ref } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { space, useTheme } from '../../../../theme';
import { GlassCapsule, useGlassShadow } from '../../../../ui/GlassCapsule';
import { Icon, type IconName } from '../../../../ui/icons';
import { Pressable } from '../../../../ui/Pressable';
import { glassEdge, pill } from '../../../../ui/pill';
import { touchTarget } from '../../../../ui/touch';
import { controlGap, useSolidCapsule } from './Controls';

const inputLine = 22;

export const composerStyles = StyleSheet.create({
  container: { paddingTop: space.sm, paddingHorizontal: space.sm, gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: controlGap },
  group: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: controlGap },
  capsule: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', minHeight: pill.composer.height, borderRadius: pill.composer.height / 2, borderWidth: glassEdge, borderColor: 'transparent' },
  field: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', minHeight: pill.composer.inside },
  fieldAlone: { paddingLeft: pill.composer.inset },
  round: { width: touchTarget, height: touchTarget, borderRadius: touchTarget / 2, alignItems: 'center', justifyContent: 'center' },
  rowButton: { width: pill.composer.button, height: pill.composer.button, borderRadius: pill.composer.button / 2 },
  capsuleButton: { width: pill.composer.inside, height: pill.composer.inside, borderRadius: pill.composer.inside / 2 },
  input: { flex: 1, fontSize: 16, lineHeight: inputLine, maxHeight: 132, minHeight: pill.composer.inside, textAlignVertical: 'bottom', paddingTop: (pill.composer.inside - inputLine) / 2, paddingBottom: (pill.composer.inside - inputLine) / 2 },
});

export function ComposerSurface({ children, testID }: { children: ReactNode; testID?: string }) {
  const lift = useGlassShadow('thick', true);
  return (
    <Animated.View pointerEvents="box-none" style={[composerStyles.container, lift]} testID={testID}>
      {children}
    </Animated.View>
  );
}

export function ComposerCapsule({ children, solid, testID }: { children: ReactNode; solid: ReturnType<typeof useSolidCapsule> | undefined; testID?: string }) {
  return (
    <GlassCapsule liquid thickness="thick" solid={solid} style={composerStyles.capsule} testID={testID}>
      {children}
    </GlassCapsule>
  );
}

export function RoundButton({
  icon,
  label,
  onPress,
  filled,
  inRow,
  inCapsule,
  testID,
  ref,
}: {
  icon: IconName;
  label: string;
  onPress?: () => void;
  filled?: boolean;
  inRow?: boolean;
  inCapsule?: boolean;
  testID?: string;
  ref?: Ref<ComponentRef<typeof View>>;
}) {
  const { colors } = useTheme();
  const lift = useGlassShadow('thick', true);
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      testID={testID}
      hitSlop={4}
      style={({ pressed }) => [
        composerStyles.round,
        inRow && composerStyles.rowButton,
        inCapsule && composerStyles.capsuleButton,
        filled && inRow && lift,
        { backgroundColor: filled ? colors.primary : 'transparent', opacity: pressed ? 0.75 : 1 },
      ]}>
      <Icon name={icon} color={filled ? colors.onPrimary : colors.inkSoft} />
    </Pressable>
  );
}
