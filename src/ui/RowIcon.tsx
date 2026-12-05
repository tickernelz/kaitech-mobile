import { StyleSheet, View } from 'react-native';
import { radius, useTheme } from '../theme';
import { Icon, type IconName } from './icons';

export function RowIcon({ name, selected = false }: { name: IconName; selected?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.well, { backgroundColor: selected ? colors.surface : colors.select }]}>
      <Icon name={name} size={22} color={colors.selectInk} variant={selected ? 'fill' : 'line'} />
    </View>
  );
}

const styles = StyleSheet.create({
  well: { width: 40, height: 40, borderRadius: radius.field, alignItems: 'center', justifyContent: 'center' },
});
