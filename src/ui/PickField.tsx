import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { radius, space, useTheme } from '../theme';
import { Icon } from './icons';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { fieldHeight } from './TextField';

export function PickField({
  label,
  value,
  placeholder,
  error,
  onPress,
  hint,
  chevron = true,
  style,
  testID,
}: {
  label: string;
  value: string | null;
  placeholder?: string;
  error?: string | null;
  onPress?: () => void;
  hint?: string;
  chevron?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const { colors } = useTheme();
  const wrong = Boolean(error);
  const body = (
    <>
      <View style={styles.text}>
        <Text variant="label" tone={wrong ? 'dangerInk' : 'inkSoft'} numberOfLines={2}>
          {label}
        </Text>
        <Text variant="bodyStrong" tone={value ? 'ink' : 'inkFaint'} numberOfLines={2}>
          {value ?? placeholder ?? ''}
        </Text>
      </View>
      {wrong ? <Icon name="alert" size={20} color={colors.dangerInk} /> : onPress && chevron ? <Icon name="chevronDown" size={20} color={colors.inkSoft} /> : null}
    </>
  );
  const look = [styles.field, wrong && styles.wrong, { backgroundColor: colors.surface, borderColor: wrong ? colors.danger : colors.line }];
  return (
    <View style={[styles.wrap, style]}>
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={[label, value ?? placeholder, error].filter(Boolean).join(', ')}
          accessibilityHint={hint}
          onPress={onPress}
          style={({ pressed }) => [...look, pressed && { backgroundColor: colors.surface2 }]}
          testID={testID}>
          {body}
        </Pressable>
      ) : (
        <View accessible accessibilityLabel={[label, value].filter(Boolean).join(', ')} style={look} testID={testID}>
          {body}
        </View>
      )}
      {error ? (
        <Text variant="footnote" tone="dangerInk" accessibilityLiveRegion="polite" accessibilityRole="alert" testID={testID ? `${testID}-error` : undefined}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  field: { minHeight: fieldHeight, borderRadius: radius.field, borderWidth: 1, flexDirection: 'row', alignItems: 'center', paddingLeft: space.x14, paddingRight: space.md, paddingVertical: space.sm, gap: space.sm },
  wrong: { borderWidth: 2, paddingLeft: space.x14 - 1, paddingRight: space.md - 1 },
  text: { flex: 1, gap: 2 },
});
