import { useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useConnection } from '../../api/network';
import { load, useResource } from '../../api/resource';
import type { Account } from '../../auth/oauth';
import { useSession } from '../../auth/session';
import { readableWidth } from '../../layout/windowClass';
import { space, useTheme } from '../../theme';
import { ConnectionBanner } from '../../ui/Banner';
import { Card, StateView } from '../../ui/Blocks';
import { Button } from '../../ui/Button';
import { useBottomInset } from '../../ui/insets';
import { PushHeader } from '../../ui/PushHeader';
import { Refresh } from '../../ui/Refresh';
import { RowIcon } from '../../ui/RowIcon';
import { Text } from '../../ui/Text';
import { lobbyRefreshMs, readRoom, roomPath, type Room } from './api';
import { blockingCodes, kaispaceCode, kaispaceError } from './errors';
import { useWhileShown } from './useWhileShown';

export function RoomScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { active } = useSession();
  const slug = String(useLocalSearchParams<{ slug: string }>().slug ?? '');
  const read = useCallback((account: Account) => readRoom(account, slug), [slug]);
  const room = useResource<Room>(slug ? roomPath(slug) : null, read, lobbyRefreshMs);
  const bottom = useBottomInset(space.xxl);
  const data = room.data;
  const code = kaispaceCode(room.error);
  const retry = useCallback(async () => {
    if (room.key && active) await load(room.key, () => readRoom(active, slug, true));
  }, [room.key, active, slug]);
  const blocked = code !== null && blockingCodes.has(code);
  useWhileShown(() => {
    if (!blocked) void room.refresh();
  }, lobbyRefreshMs);
  const connection = useConnection({ shown: data !== undefined, failed: room.error !== undefined && data !== undefined, refresh: () => void room.refresh() });
  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="kaispace-room">
      <PushHeader title={data?.name ?? t('kaispace.title')} fallback="/kaispace" />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: bottom }]} refreshControl={<Refresh onRefresh={retry} />} showsVerticalScrollIndicator={false}>
        <ConnectionBanner notice={connection.notice} onRetry={() => void retry()} parentGap={space.md} testID="kaispace-room-connection" />
        {data ? (
          <Card testID="kaispace-room-card">
            <View style={styles.head}>
              <RowIcon name="room" />
              <View style={styles.lines}>
                <Text variant="headline">{data.name}</Text>
                {data.ownerName ? (
                  <Text variant="footnote" tone="inkSoft">
                    {t('kaispace.owner', { name: data.ownerName })}
                  </Text>
                ) : null}
              </View>
            </View>
            <Text variant="callout" testID="kaispace-room-online">
              {t('kaispace.online', { count: data.playerCount, max: data.maxPlayers })}
            </Text>
          </Card>
        ) : (
          <View>
            <StateView
              offline={!connection.online}
              loading={room.loading && room.error === undefined}
              error={code === null ? room.error : undefined}
              empty={code !== null ? { title: kaispaceError(room.error, t), icon: blocked ? 'doorLocked' : 'alert' } : undefined}
              onRetry={() => void retry()}
              testID="kaispace-room"
            />
            {code !== null && !blocked && code !== 'not_found' ? <Button label={t('kaispace.retry')} kind="secondary" onPress={() => void retry()} style={styles.retry} testID="kaispace-room-retry" /> : null}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingHorizontal: space.lg, paddingTop: space.lg, gap: space.md, width: '100%', maxWidth: readableWidth, alignSelf: 'center', flexGrow: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  lines: { flex: 1, gap: space.xs },
  retry: { alignSelf: 'center' },
});
