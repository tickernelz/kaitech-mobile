import { useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { radius, space, touch, type as typography, useTheme } from '../theme';
import { Text } from './Text';

export type TextFieldRef = ComponentRef<typeof TextInput>;

export const fieldHeight = 60;

const labelInset = space.x14 - 1;

export function TextField({
  label,
  hint,
  error,
  invalid = false,
  trailing,
  style,
  ref,
  onFocus,
  onBlur,
  ...props
}: Omit<TextInputProps, 'ref'> & { label: string; hint?: string; error?: string | null; invalid?: boolean; trailing?: ReactNode; ref?: Ref<TextFieldRef> }) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const wrong = invalid || Boolean(error);
  const edge = wrong ? colors.danger : focused ? colors.focus : colors.line;
  return (
    <View style={styles.wrap}>
      <View style={[styles.field, wrong && styles.fieldWrong, { backgroundColor: colors.surface, borderColor: edge }]} testID={props.testID ? `${props.testID}-field` : undefined}>
        <Text variant="label" tone={wrong ? 'dangerInk' : 'inkSoft'} importantForAccessibility="no" numberOfLines={1} style={[styles.label, wrong && styles.labelWrong]}>
          {label}
        </Text>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityHint={hint}
          placeholderTextColor={colors.inkFaint}
          selectionColor={colors.focus}
          cursorColor={colors.focus}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          style={[typography.bodyStrong, styles.input, wrong && styles.inputWrong, trailing ? styles.inputBeforeTrailing : null, { color: colors.ink }, style]}
          {...props}
        />
        {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
      </View>
      {error ? (
        <Text
          variant="footnote"
          tone="dangerInk"
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
          testID={props.testID ? `${props.testID}-error` : undefined}>
          {error}
        </Text>
      ) : hint ? (
        <Text variant="footnote" tone="inkSoft">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  field: { minHeight: fieldHeight, borderRadius: radius.field, borderWidth: 1 },
  fieldWrong: { borderWidth: 2 },
  input: { minHeight: fieldHeight - 2, paddingLeft: labelInset, paddingRight: space.md - 1, paddingTop: space.xl + space.x3, paddingBottom: space.sm + 1 },
  inputWrong: { minHeight: fieldHeight - 4, paddingLeft: labelInset - 1, paddingTop: space.xl + space.x3 - 1, paddingBottom: space.sm },
  inputBeforeTrailing: { paddingRight: touch.min },
  trailing: { position: 'absolute', right: 0, top: 0, bottom: 0, justifyContent: 'center' },
  label: { position: 'absolute', top: space.sm + 1, left: labelInset, right: space.md - 1 },
  labelWrong: { top: space.sm, left: labelInset - 1 },
});
