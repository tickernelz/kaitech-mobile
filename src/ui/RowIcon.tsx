import { StyleSheet, View } from 'react-native';
import { radius, useTheme } from '../theme';
import { Icon, type IconName } from './icons';

export function RowIcon({ name, selected = false, tone }: { name: IconName; selected?: boolean; tone?: 'danger' }) {
  const { colors } = useTheme();
  const fill = selected ? colors.surface : tone === 'danger' ? colors.dangerBand : colors.select;
  const ink = tone === 'danger' ? colors.dangerInk : colors.selectInk;
  return (
    <View style={[styles.well, { backgroundColor: fill }]}>
      <Icon name={name} size={22} color={ink} variant={selected ? 'fill' : 'line'} />
    </View>
  );
}

const styles = StyleSheet.create({
  well: { width: 40, height: 40, borderRadius: radius.field, alignItems: 'center', justifyContent: 'center' },
});
