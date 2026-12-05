import { StyleSheet, View } from 'react-native';
import { space, useTheme } from '../theme';
import { Icon } from '../ui/icons';
import { Text } from '../ui/Text';

export function FailureNote({ text, testID }: { text: string; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.row} accessible accessibilityRole="alert" accessibilityLiveRegion="polite" testID={testID}>
      <Icon name="alert" size={18} color={colors.dangerInk} />
      <Text variant="footnote" tone="dangerInk" style={styles.text}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  text: { flex: 1 },
});
