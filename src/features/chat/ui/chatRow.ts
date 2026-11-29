import { StyleSheet } from 'react-native';
import { space, stroke } from '../../../theme';

export const chatRow = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingLeft: space.lg, minHeight: 76 },
  body: { flex: 1, paddingVertical: space.md, paddingRight: space.lg, gap: 2, borderBottomWidth: stroke.hairline },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
