import { StyleSheet, View } from 'react-native';
import { radius, useTheme } from '../theme';
import { Icon, type IconName } from './icons';

export function RowIcon({ name, selected = false, tone }: { name: IconName; selected?: boolean; tone?: 'danger' | 'neutral' }) {
  const { colors } = useTheme();
  const fill = selected ? colors.surface : tone === 'danger' ? colors.dangerBand : tone === 'neutral' ? colors.neutralBand : colors.select;
  const ink = tone === 'danger' ? colors.dangerInk : tone === 'neutral' ? colors.neutralInk : colors.selectInk;
  return (
    <View style={[styles.well, { backgroundColor: fill }]}>
      <Icon name={name} size={22} color={ink} variant={selected ? 'fill' : 'line'} />
    </View>
  );
}

const styles = StyleSheet.create({
  well: { width: 40, height: 40, borderRadius: radius.field, alignItems: 'center', justifyContent: 'center' },
});
