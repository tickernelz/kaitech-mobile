import { StyleSheet, View } from 'react-native';
import { space } from '../../theme';
import { TileGlyph } from '../../ui/GroupRow';
import { Text } from '../../ui/Text';
import type { FileItem } from './api';
import { tileOf } from './format';

export function FileHead({ file, meta }: { file: FileItem; meta: string }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={[file.name, meta].filter(Boolean).join(', ')} testID="file-head">
      <TileGlyph tile={tileOf(file)} />
      <View style={styles.text}>
        <Text variant="row" numberOfLines={2}>
          {file.name}
        </Text>
        {meta ? (
          <Text variant="footnote" tone="inkSoft">
            {meta}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingBottom: space.x14 },
  text: { flex: 1, gap: 2 },
});
