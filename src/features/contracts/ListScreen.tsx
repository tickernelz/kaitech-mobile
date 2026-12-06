import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SectionList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useConnection } from '../../api/network';
import { useLanguage } from '../../i18n';
import { intlLocale } from '../../i18n/language';
import { readableWidth } from '../../layout/windowClass';
import { space, useTheme } from '../../theme';
import { StateView } from '../../ui/Blocks';
import { ConnectionBanner } from '../../ui/Banner';
import { useBottomInset } from '../../ui/insets';
import { PushHeader } from '../../ui/PushHeader';
import { Refresh } from '../../ui/Refresh';
import type { ContractSummary } from './api';
import { rowDate, shortDay, statusView } from './format';
import { ContractRow, Note, SectionTitle } from './parts';
import { useContractList } from './useContracts';

type Part = { key: 'needs' | 'history'; data: ContractSummary[] };

export function contractHref(id: number) {
  return { pathname: '/contracts/[id]' as const, params: { id: String(id) } };
}

export function ListScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const locale = intlLocale(useLanguage().language);
  const list = useContractList();
  const bottom = useBottomInset(space.xxl);
  const data = list.data;
  const connection = useConnection({ shown: data !== undefined, failed: list.error !== undefined && data !== undefined, refresh: () => void list.refresh() });
  const [now] = useState(() => new Date());
  const sections = useMemo<Part[]>(
    () => (data ? ([{ key: 'needs', data: data.needsAction }, { key: 'history', data: data.history }] as Part[]).filter((part) => part.data.length > 0) : []),
    [data],
  );
  const empty = data !== undefined && sections.length === 0;
  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="contracts">
      <PushHeader title={t('contracts.title')} fallback="/work" />
      <SectionList
        sections={sections}
        keyExtractor={(item) => String(item.id)}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={[styles.list, { paddingBottom: bottom }]}
        refreshControl={<Refresh onRefresh={list.refresh} />}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={<ConnectionBanner notice={connection.notice} onRetry={() => void list.refresh()} parentGap={space.md} testID="contracts-connection" />}
        renderSectionHeader={({ section }) => (
          <View style={styles.head}>
            <SectionTitle
              title={t(section.key === 'needs' ? 'contracts.needsAction' : 'contracts.history')}
              count={section.key === 'needs' ? section.data.length : undefined}
              testID={`contracts-section-${section.key}`}
            />
          </View>
        )}
        SectionSeparatorComponent={({ leadingItem, trailingSection }) => (leadingItem && trailingSection ? <View style={styles.gap} /> : null)}
        renderItem={({ item, index, section }) => {
          const view = statusView(item, now);
          const when = rowDate(item);
          return (
            <ContractRow
              title={item.number || item.kindLabel}
              icon={view.icon}
              tile={view.tile}
              chip={{ tone: view.tone, label: t(view.chip as never) }}
              meta={when ? t(when.key, { date: shortDay(when.value, locale, now) }) : ''}
              first={index === 0}
              last={index === section.data.length - 1}
              onPress={() => router.push(contractHref(item.id))}
              testID={`contracts-row-${item.id}`}
            />
          );
        }}
        ListFooterComponent={data && !empty && data.visibilityNote ? <View style={styles.footer}><Note icon="shield" text={data.visibilityNote} testID="contracts-note" /></View> : undefined}
        ListEmptyComponent={
          <View style={styles.empty}>
            <StateView
              offline={!connection.online && data === undefined}
              loading={list.loading && data === undefined}
              error={data === undefined ? list.error : undefined}
              empty={empty ? { title: t('contracts.emptyTitle'), body: data?.visibilityNote || undefined, icon: 'contract' } : undefined}
              onRetry={() => void list.refresh()}
              testID="contracts"
            />
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingHorizontal: space.lg, paddingTop: space.lg, width: '100%', maxWidth: readableWidth, alignSelf: 'center', flexGrow: 1 },
  head: { paddingBottom: space.md },
  gap: { height: space.md },
  footer: { paddingTop: space.md },
  empty: { flex: 1 },
});
