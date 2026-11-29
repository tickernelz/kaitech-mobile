import { StyleSheet, View } from 'react-native';
import { radius, useTheme } from '../theme';
import { Icon, type IconName } from './icons';

export function RowIcon({ name, selected = false }: { name: IconName; selected?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.well, { backgroundColor: selected ? colors.surface : colors.surface2 }]}>
      <Icon name={name} size={20} color={selected ? colors.primary : colors.inkSoft} variant={selected ? 'fill' : 'line'} />
    </View>
  );
}

const styles = StyleSheet.create({
  well: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
