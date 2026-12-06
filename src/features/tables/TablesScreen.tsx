import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useConnection } from '../../api/network';
import { useResource } from '../../api/resource';
import { readableWidth } from '../../layout/windowClass';
import { space, useTheme } from '../../theme';
import { ConnectionBanner } from '../../ui/Banner';
import { StateView } from '../../ui/Blocks';
import { GroupRow, TileGlyph } from '../../ui/GroupRow';
import { useBottomInset } from '../../ui/insets';
import { PushHeader } from '../../ui/PushHeader';
import { Refresh } from '../../ui/Refresh';
import { readTables } from './api';

export const tablesPath = 'tables.list';

export function TablesScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const tables = useResource(tablesPath, readTables, 60_000, true);
  const rows = tables.data ?? [];
  const bottom = useBottomInset(space.xxl);
  const connection = useConnection({ shown: rows.length > 0, failed: tables.error !== undefined && rows.length > 0, refresh: () => void tables.refresh() });
  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="tables">
      <PushHeader title={t('tables.title')} />
      <FlashList
        data={rows}
        keyExtractor={(row) => String(row.id)}
        contentContainerStyle={{ ...styles.list, paddingBottom: bottom }}
        refreshControl={<Refresh onRefresh={tables.refresh} />}
        testID="tables-list"
        ListHeaderComponent={
          <View style={styles.head}>
            <ConnectionBanner notice={connection.notice} onRetry={() => void tables.refresh()} parentGap={space.md} testID="tables-connection" />
          </View>
        }
        renderItem={({ item, index }) => (
          <GroupRow
            first={index === 0}
            last={index === rows.length - 1}
            lead={<TileGlyph tile={{ icon: 'docTable', fill: 'okBand', ink: 'okInk' }} />}
            title={item.name}
            meta={item.views.map((view) => t(`tables.view.${view}`)).join(' · ')}
            onPress={() => router.push({ pathname: '/tables/[id]', params: { id: String(item.id) } })}
            testID={`tables-row-${item.id}`}
          />
        )}
        ListEmptyComponent={
          <StateView
            offline={!connection.online && tables.data === undefined}
            loading={tables.loading && tables.data === undefined}
            error={tables.data === undefined ? tables.error : undefined}
            empty={{ title: t('tables.none'), body: t('tables.noneBody'), icon: 'table' }}
            onRetry={() => void tables.refresh()}
            testID="tables"
          />
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingHorizontal: space.lg, paddingTop: space.lg, width: '100%', maxWidth: readableWidth, alignSelf: 'center' },
  head: { paddingBottom: space.md },
});
