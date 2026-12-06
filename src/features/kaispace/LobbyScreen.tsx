import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useConnection } from '../../api/network';
import { load, useResource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { readableWidth } from '../../layout/windowClass';
import { radius, space, stroke, useTheme } from '../../theme';
import { Banner, ConnectionBanner } from '../../ui/Banner';
import { StateView } from '../../ui/Blocks';
import { Button } from '../../ui/Button';
import { prompt } from '../../ui/dialog';
import { Icon } from '../../ui/icons';
import { useBottomInset } from '../../ui/insets';
import { Divider, Row } from '../../ui/List';
import { PushHeader } from '../../ui/PushHeader';
import { Refresh } from '../../ui/Refresh';
import { RowIcon } from '../../ui/RowIcon';
import { Text } from '../../ui/Text';
import { showFailure } from '../../ui/undo';
import { busiest, createRoom, lobbyPath, lobbyRefreshMs, readLobby, roomNameMax, type Lobby, type Room } from './api';
import { blockingCodes, kaispaceCode, kaispaceError } from './errors';
import { useWhileShown } from './useWhileShown';

export function roomHref(slug: string, name?: string) {
  return { pathname: '/kaispace/[slug]' as const, params: name ? { slug, name } : { slug } };
}

export function LobbyScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { active } = useSession();
  const lobby = useResource<Lobby>(lobbyPath, readLobby, lobbyRefreshMs, true);
  const bottom = useBottomInset(space.xxl);
  const [creating, setCreating] = useState(false);
  const data = lobby.data;
  const code = kaispaceCode(lobby.error);
  const retry = useCallback(async () => {
    if (lobby.key && active) await load(lobby.key, () => readLobby(active, true));
  }, [lobby.key, active]);
  const blocked = code !== null && blockingCodes.has(code);
  useWhileShown(() => {
    if (!blocked) void lobby.refresh();
  }, lobbyRefreshMs);
  const connection = useConnection({ shown: data !== undefined, failed: lobby.error !== undefined && data !== undefined && code === null, refresh: () => void lobby.refresh() });
  const rooms = data?.rooms ?? [];
  const target = busiest(rooms);
  const open = (room: Room) => router.push(roomHref(room.slug, room.name));
  const create = async () => {
    if (!active || creating) return;
    const name = await prompt({
      title: t('kaispace.createTitle'),
      input: { label: t('kaispace.roomName'), required: true, maxLength: roomNameMax },
      confirm: t('kaispace.create'),
      testID: 'kaispace-create-dialog',
    });
    if (!name?.trim()) return;
    setCreating(true);
    try {
      const room = await createRoom(active, name);
      void lobby.refresh();
      open(room);
    } catch (error) {
      showFailure(kaispaceError(error, t));
    } finally {
      setCreating(false);
    }
  };
  const header = (
    <View style={styles.header}>
      <ConnectionBanner notice={connection.notice} onRetry={() => void retry()} parentGap={space.md} testID="kaispace-connection" />
      {data && lobby.error !== undefined && code !== null ? (
        <Banner tone="warn" icon="alert" text={kaispaceError(lobby.error, t)} action={blocked ? undefined : { label: t('kaispace.retry'), onPress: () => void retry(), testID: 'kaispace-banner-retry' }} testID="kaispace-banner" />
      ) : null}
      {data ? (
        <View style={styles.actions}>
          <Button label={t('kaispace.quickJoin')} icon="room" disabled={!target} onPress={() => target && open(target)} style={styles.action} testID="kaispace-quick-join" />
          {data.canCreate ? <Button label={t('kaispace.create')} kind="secondary" icon="add" busy={creating} onPress={() => void create()} style={styles.action} testID="kaispace-create" /> : null}
        </View>
      ) : null}
      {rooms.length ? (
        <Text variant="headline" accessibilityRole="header" testID="kaispace-rooms-title">
          {t('kaispace.rooms', { count: rooms.length })}
        </Text>
      ) : null}
    </View>
  );
  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="kaispace-lobby">
      <PushHeader title={t('kaispace.title')} fallback="/work" />
      <FlatList
        data={rooms}
        keyExtractor={(room) => room.id}
        contentContainerStyle={[styles.list, { paddingBottom: bottom }]}
        refreshControl={<Refresh onRefresh={retry} />}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={header}
        ItemSeparatorComponent={() => (
          <View style={[styles.edges, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            <Divider inset={space.md + 40 + space.md} />
          </View>
        )}
        renderItem={({ item, index }) => (
          <View
            style={[
              styles.edges,
              { backgroundColor: colors.surface, borderColor: colors.line },
              index === 0 && styles.first,
              index === rooms.length - 1 && styles.last,
            ]}>
            <Row
              title={item.name}
              detail={t('kaispace.online', { count: item.playerCount, max: item.maxPlayers })}
              leading={<RowIcon name="room" />}
              trailing={<Icon name="forward" size={20} color={colors.inkFaint} />}
              onPress={() => open(item)}
              testID={`kaispace-room-${item.slug}`}
            />
          </View>
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <StateView
              offline={!connection.online && data === undefined}
              loading={lobby.loading && data === undefined && lobby.error === undefined}
              error={data === undefined && code === null ? lobby.error : undefined}
              empty={
                data === undefined && code !== null
                  ? { title: kaispaceError(lobby.error, t), icon: blocked ? 'doorLocked' : 'alert' }
                  : data
                    ? { title: t('kaispace.emptyTitle'), body: t(data.canCreate ? 'kaispace.emptyBodyCreate' : 'kaispace.emptyBody'), icon: 'kaispace' }
                    : undefined
              }
              onRetry={() => void retry()}
              testID="kaispace"
            />
            {data === undefined && code !== null && !blocked ? <Button label={t('kaispace.retry')} kind="secondary" onPress={() => void retry()} style={styles.retry} testID="kaispace-retry" /> : null}
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingHorizontal: space.lg, paddingTop: space.lg, width: '100%', maxWidth: readableWidth, alignSelf: 'center', flexGrow: 1 },
  header: { gap: space.md, paddingBottom: space.md },
  actions: { flexDirection: 'row', gap: space.sm },
  action: { flex: 1 },
  edges: { borderLeftWidth: stroke.thin, borderRightWidth: stroke.thin, overflow: 'hidden' },
  first: { borderTopWidth: stroke.thin, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  last: { borderBottomWidth: stroke.thin, borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card },
  empty: { flex: 1 },
  retry: { alignSelf: 'center' },
});
