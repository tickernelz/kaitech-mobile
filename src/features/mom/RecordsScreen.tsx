import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useResource } from '../../api/resource';
import { useCapsulePadding } from '../../layout/capsuleRoom';
import { useBottomInset } from '../../ui/insets';
import { readableWidth, useOneLineUntilScaled } from '../../layout/windowClass';
import { radius, space, stroke, useTheme } from '../../theme';
import { Button } from '../../ui/Button';
import { Segmented, StateView, useErrorText } from '../../ui/Blocks';
import { Icon, type IconName } from '../../ui/icons';
import { Pressable } from '../../ui/Pressable';
import { SearchField } from '../../ui/SearchField';
import { PushHeader } from '../../ui/PushHeader';
import { Text } from '../../ui/Text';
import { showNotice } from '../../ui/undo';
import { readProgrammes } from '../discovery/programmes';
import { UploadCard } from './parts';
import { allProgrammes, ProgrammeChip } from './ProgrammeChip';
import { recordPage, type RecordKind } from './records';
import { Refresh } from '../../ui/Refresh';
import { useSession } from '../../auth/session';
import { retry, retryable, useUploads } from './uploads';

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

const recordingTiles: Record<string, [IconName, Tone]> = {
  uploading: ['upload', 'select'],
  awaiting_import: ['clock', 'neutral'],
  uploaded: ['cloudUpload', 'info'],
  transcribing: ['wave', 'select'],
  transcribed: ['checkCircle', 'ok'],
  failed: ['alert', 'danger'],
};

const tileSize = 40;

function toneColors(colors: ReturnType<typeof useTheme>['colors'], tone: Tone): [string, string] {
  if (tone === 'ok') return [colors.okBand, colors.okInk];
  if (tone === 'warn') return [colors.warnBand, colors.warnInk];
  if (tone === 'danger') return [colors.dangerBand, colors.dangerInk];
  if (tone === 'info') return [colors.infoBand, colors.infoInk];
  if (tone === 'select') return [colors.select, colors.selectInk];
  return [colors.neutralBand, colors.neutralInk];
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
  const [programme, setProgramme] = useState(allProgrammes);
  const errorText = useErrorText();
  const programmes = useResource('discovery.programmes', readProgrammes, 60_000, true);
  const uploads = useUploads(active?.id ?? null);
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(typed.trim());
      setLimit(pageSize);
    }, settleMs);
    return () => clearTimeout(timer);
  }, [typed]);
  const programmeId = programme === allProgrammes ? 0 : Number(programme);
  const page = useResource(`mom.records.${kind}.${programmeId}.${limit}.${state}.${search}`, (account) => recordPage(account, kind, search, limit, state, programmeId));
  const states = page.data?.states ?? [];
  const lines = page.data?.lines ?? [];
  const pending = uploads.filter((one) => one.state !== 'done');
  const titleLines = useOneLineUntilScaled();

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID={`mom-records-${kind}`}>
      <PushHeader
        title={t(`mom.records.${kind}`)}
        subtitle={page.data ? t('mom.records.count', { count: page.data.total }) : undefined}
        actions={
          <ProgrammeChip
            programmes={programmes.data}
            value={programme}
            onChange={(next) => {
              setProgramme(next);
              setLimit(pageSize);
            }}
            testID="mom-records-programme"
          />
        }
      />
      <FlatList
        data={lines}
        keyExtractor={(line) => String(line.id)}
        contentContainerStyle={[styles.content, { paddingBottom: listBottom }]}
        testID="mom-records-list"
        keyboardShouldPersistTaps="handled"
        refreshControl={<Refresh onRefresh={page.refresh} />}
        ListHeaderComponent={
          <View style={styles.head}>
            {kind === 'recordings' ? (
              <View style={styles.actions}>
                <Button icon="mic" label={t('mom.record')} onPress={() => router.push('/mom/new')} testID="records-record" style={styles.flex} />
                <Button kind="outline" icon="upload" label={t('mom.setup.uploadFile')} onPress={() => router.push({ pathname: '/mom/new', params: { start: 'file' } })} testID="records-upload" style={styles.flex} />
              </View>
            ) : null}
            {pending.length ? (
              <View style={[styles.note, { backgroundColor: colors.okBand }]} testID="mom-records-safe">
                <Icon name="checkCircle" size={20} color={colors.okInk} />
                <Text variant="footnote" tone="okInk" style={styles.flex}>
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
        renderItem={({ item, index }) => {
          const label = page.data?.states.find((one) => one.key === item.state)?.label ?? item.state;
          const tone = stateTones[item.state] ?? 'neutral';
          const [band, ink] = toneColors(colors, tone);
          const [tileIcon, tileTone] = kind === 'recordings' ? (recordingTiles[item.state] ?? [icons[kind], tone]) : [icons[kind], tone];
          const [tileBand, tileInk] = toneColors(colors, tileTone);
          const first = index === 0;
          const last = index === lines.length - 1;
          const local = kind === 'recordings' && item.state === 'failed' ? uploads.find((one) => one.recordingId === item.id && retryable(one)) : undefined;
          return (
            <View
              style={[styles.segment, { backgroundColor: colors.surface, borderColor: colors.line }, first && styles.segmentFirst, last && styles.segmentLast]}
              testID={`mom-record-segment-${item.id}`}>
            {first ? null : <View style={[styles.divider, { backgroundColor: colors.line }]} testID="mom-record-rule" />}
            <View style={styles.line}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={[item.title, label, item.detail].filter(Boolean).join(', ')}
              disabled={!item.meetingId || kind === 'removals'}
              onPress={item.meetingId && kind !== 'removals' ? () => router.push({ pathname: '/mom/[meeting]', params: { meeting: String(item.meetingId) } }) : undefined}
              testID={`mom-record-${item.id}`}
              style={({ pressed }) => [styles.row, styles.flex, { backgroundColor: pressed ? colors.surface2 : colors.surface }]}>
              <View style={[styles.tile, { backgroundColor: tileBand }]} testID={`mom-record-tile-${item.id}`}>
                <Icon name={tileIcon} size={22} color={tileInk} />
              </View>
              <View style={styles.rowText}>
                <Text variant="row" numberOfLines={titleLines}>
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
            {local ? (
              <Button
                kind="outline"
                height={40}
                label={t('mom.upload.retry')}
                onPress={() => void retry(local.key).catch((error: unknown) => showNotice(errorText(error)))}
                style={styles.retry}
                testID={`mom-record-retry-${item.id}`}
              />
            ) : null}
            </View>
            </View>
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
  content: { paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.xxl, width: '100%', maxWidth: readableWidth, alignSelf: 'center' },
  search: { paddingBottom: space.md },
  head: { gap: space.md },
  actions: { flexDirection: 'row', gap: space.sm },
  flex: { flex: 1 },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.x10, borderRadius: radius.card, paddingHorizontal: space.md, paddingVertical: space.x10 },
  segment: { borderLeftWidth: stroke.thin, borderRightWidth: stroke.thin, overflow: 'hidden' },
  segmentFirst: { borderTopWidth: stroke.thin, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  segmentLast: { borderBottomWidth: stroke.thin, borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card },
  divider: { height: stroke.thin, marginLeft: space.md + tileSize + space.md },
  line: { flexDirection: 'row', alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md },
  retry: { marginRight: space.md },
  tile: { width: tileSize, height: tileSize, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, gap: space.xs },
  rowMeta: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  chip: { flexDirection: 'row', alignItems: 'center', gap: space.x5, borderRadius: radius.pill, paddingHorizontal: space.sm, minHeight: 22 },
  dot: { width: 6, height: 6, borderRadius: radius.pill },
  more: { paddingTop: space.md },
});
