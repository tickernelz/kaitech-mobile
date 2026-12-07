import { StyleSheet } from 'react-native';
import { radius, space } from '../../../theme';

export const rowAvatar = 40;

export const chatRow = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.x10, paddingHorizontal: space.lg, minHeight: 63 },
  body: { flex: 1, gap: 2 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  side: { alignItems: 'flex-end', gap: space.xs },
  badge: { minHeight: 20, minWidth: 20, borderRadius: radius.pill, paddingHorizontal: space.x6, alignItems: 'center', justifyContent: 'center' },
});
