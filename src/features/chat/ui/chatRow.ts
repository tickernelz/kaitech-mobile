import { StyleSheet } from 'react-native';
import { radius, space } from '../../../theme';

export const rowAvatar = 40;

export const chatRow = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingLeft: space.lg, minHeight: 64 },
  body: { flex: 1, paddingVertical: space.sm, paddingRight: space.lg, gap: 2 },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  badge: { minWidth: 20, height: 20, borderRadius: radius.pill, paddingHorizontal: space.xs, alignItems: 'center', justifyContent: 'center' },
});
