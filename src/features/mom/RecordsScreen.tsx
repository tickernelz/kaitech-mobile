import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useResource } from '../../api/resource';
import { useCapsulePadding } from '../../layout/capsuleRoom';
import { useBottomInset } from '../../ui/insets';
import { readableWidth } from '../../layout/windowClass';
import { radius, space, stroke, useTheme } from '../../theme';
import { Button } from '../../ui/Button';
import { Segmented, StateView } from '../../ui/Blocks';
import { Icon } from '../../ui/icons';
import { Pressable } from '../../ui/Pressable';
import { SearchField } from '../../ui/SearchField';
import { PushHeader } from '../../ui/PushHeader';
import { Text } from '../../ui/Text';
import { UploadCard } from './parts';
import { recordPage, type RecordKind } from './records';
import { Refresh } from '../../ui/Refresh';
import { useSession } from '../../auth/session';
import { useUploads } from './uploads';

const pageSize = 40;
const settleMs = 300;

const icons = { recordings: 'wave', minutes: 'minutes', removals: 'trash' } as const;

type Tone = 'neutral' | 'select' | 'ok' | 'warn' | 'danger' | 'info';

const stateTones: Record<string, Tone> = {
  uploading: 'neutral',
  awaiting_import: 'neutral',
  uploaded: 'info',
  transcribing: 'select',
  transcribed: 'ok',
  failed: 'danger',
};

function toneColors(colors: ReturnType<typeof useTheme>['colors'], tone: Tone): [string, string] {
  if (tone === 'ok') return [colors.okBand, colors.okInk];
  if (tone === 'warn') return [colors.warnBand, colors.warnInk];
  if (tone === 'danger') return [colors.dangerBand, colors.dangerInk];
  if (tone === 'info') return [colors.infoBand, colors.infoInk];
  if (tone === 'select') return [colors.select, colors.selectInk];
  return [colors.surface2, colors.inkSoft];
}

export function RecordsScreen({ kind }: { kind: RecordKind }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { active } = useSession();
  const inset = useBottomInset(0);
  const listBottom = useCapsulePadding(space.xxl, inset);
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(pageSize);
  const [state, setState] = useState('');
  const uploads = useUploads(active?.id ?? null);
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(typed.trim());
      setLimit(pageSize);
    }, settleMs);
    return () => clearTimeout(timer);
  }, [typed]);
  const page = useResource(`mom.records.${kind}.${limit}.${state}.${search}`, (account) => recordPage(account, kind, search, limit, state));
  const states = page.data?.states ?? [];
  const lines = page.data?.lines ?? [];
  const pending = uploads.filter((one) => one.state !== 'done');

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID={`mom-records-${kind}`}>
      <PushHeader title={t(`mom.records.${kind}`)} subtitle={page.data ? t('mom.records.count', { count: page.data.total }) : undefined} />
      <FlatList
        data={lines}
        keyExtractor={(line) => String(line.id)}
        contentContainerStyle={[styles.content, { paddingBottom: listBottom }]}
        keyboardShouldPersistTaps="handled"
        refreshControl={<Refresh onRefresh={page.refresh} />}
        ListHeaderComponent={
          <View style={styles.head}>
            {kind === 'recordings' ? (
              <View style={styles.actions}>
                <Button label={t('mom.record')} onPress={() => router.push('/mom/new')} testID="records-record" style={styles.flex} />
                <Button kind="secondary" label={t('mom.setup.uploadFile')} onPress={() => router.push({ pathname: '/mom/new', params: { start: 'file' } })} testID="records-upload" style={styles.flex} />
              </View>
            ) : null}
            {pending.length ? (
              <View style={[styles.note, { backgroundColor: colors.okBand }]}>
                <Text variant="callout" tone="okInk">
                  {t('mom.records.safeClose')}
                </Text>
              </View>
            ) : null}
            {pending.map((upload) => (
              <UploadCard key={upload.key} upload={upload} />
            ))}
            {states.length ? (
              <Segmented
                options={[{ value: '', label: t('mom.followups.status.all') }, ...states.map((one) => ({ value: one.key, label: one.label }))]}
                value={state}
                onChange={(next) => {
                  setState(next);
                  setLimit(pageSize);
                }}
                inset={space.lg}
                testID="mom-records-state"
              />
            ) : null}
            <SearchField label={t('mom.records.search')} value={typed} onChangeText={setTyped} returnKeyType="search" autoCorrect={false} testID="mom-records-search" />
          </View>
        }
        ListHeaderComponentStyle={styles.search}
        renderItem={({ item }) => {
          const label = page.data?.states.find((one) => one.key === item.state)?.label ?? item.state;
          const tone = stateTones[item.state] ?? 'neutral';
          const [band, ink] = toneColors(colors, tone);
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={[item.title, label, item.detail].filter(Boolean).join(', ')}
              disabled={!item.meetingId || kind === 'removals'}
              onPress={item.meetingId && kind !== 'removals' ? () => router.push({ pathname: '/mom/[meeting]', params: { meeting: String(item.meetingId) } }) : undefined}
              testID={`mom-record-${item.id}`}
              style={({ pressed }) => [styles.row, { borderColor: colors.line, backgroundColor: pressed ? colors.surface2 : colors.surface }]}>
              <View style={[styles.tile, { backgroundColor: band }]}>
                <Icon name={icons[kind]} size={20} color={ink} />
              </View>
              <View style={styles.rowText}>
                <Text variant="callout" style={styles.strong} numberOfLines={2}>
                  {item.title || t('mom.records.untitled')}
                </Text>
                <View style={styles.rowMeta}>
                  <View style={[styles.chip, { backgroundColor: band }]}>
                    <View style={[styles.dot, { backgroundColor: ink }]} />
                    <Text variant="label" style={{ color: ink }}>
                      {label}
                    </Text>
                  </View>
                  <Text variant="footnote" tone="inkSoft" numberOfLines={1} style={styles.flex}>
                    {item.detail}
                  </Text>
                </View>
              </View>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          <StateView
            loading={page.loading && !page.data}
            error={page.data ? undefined : page.error}
            empty={{ title: t('mom.records.none'), icon: icons[kind] }}
            onRetry={() => void page.refresh()}
            testID="mom-records"
          />
        }
        ListFooterComponent={
          page.data && page.data.total > lines.length ? (
            <View style={styles.more}>
              <Button kind="plain" label={t('mom.more')} onPress={() => setLimit((count) => count + pageSize)} testID="mom-records-more" />
            </View>
          ) : undefined
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingHorizontal: space.lg, paddingBottom: space.xxl, gap: space.md, width: '100%', maxWidth: readableWidth, alignSelf: 'center' },
  search: { paddingBottom: space.sm },
  head: { gap: space.md },
  actions: { flexDirection: 'row', gap: space.md },
  flex: { flex: 1 },
  note: { borderRadius: radius.card, paddingHorizontal: space.lg, paddingVertical: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 72, paddingHorizontal: space.md, borderRadius: radius.card, borderWidth: stroke.thin },
  tile: { width: 40, height: 40, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, gap: space.xs },
  rowMeta: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  chip: { flexDirection: 'row', alignItems: 'center', gap: space.xs, borderRadius: radius.pill, paddingHorizontal: space.sm, height: 22 },
  dot: { width: 6, height: 6, borderRadius: radius.pill },
  strong: { fontWeight: '600' },
  more: { paddingTop: space.md },
});
