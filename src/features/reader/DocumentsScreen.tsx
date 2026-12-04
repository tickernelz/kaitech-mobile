import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useResource } from '../../api/resource';
import { useFormatters } from '../../i18n';
import { readableWidth } from '../../layout/windowClass';
import { radius, space, stroke, useTheme } from '../../theme';
import { Button } from '../../ui/Button';
import { StateView } from '../../ui/Blocks';
import { Icon } from '../../ui/icons';
import { Pressable } from '../../ui/Pressable';
import { PushHeader } from '../../ui/PushHeader';
import { Refresh } from '../../ui/Refresh';
import { SearchField } from '../../ui/SearchField';
import { Text } from '../../ui/Text';
import { parseServerDate } from '../discovery/dates';
import { documentPage, documents } from './documents';

const settleMs = 300;

export function DocumentsScreen({ programme }: { programme: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { date } = useFormatters();
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(documentPage);
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(typed.trim());
      setLimit(documentPage);
    }, settleMs);
    return () => clearTimeout(timer);
  }, [typed]);
  const page = useResource(`reader.documents.${programme}.${limit}.${search}`, (account) => documents(account, programme, search, limit));
  const lines = page.data?.lines ?? [];
  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="documents-screen">
      <PushHeader title={t('reader.documents')} subtitle={page.data ? t('reader.count', { n: page.data.total }) : undefined} />
      <FlatList
        data={lines}
        keyExtractor={(line) => String(line.id)}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<Refresh onRefresh={page.refresh} />}
        ListHeaderComponent={<SearchField label={t('reader.search')} value={typed} onChangeText={setTyped} returnKeyType="search" autoCorrect={false} testID="documents-search" />}
        ListHeaderComponentStyle={styles.head}
        renderItem={({ item }) => {
          const at = parseServerDate(item.changedAt);
          const detail = [item.changedBy, at ? date(at) : ''].filter(Boolean).join(' · ');
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={[item.name, detail].filter(Boolean).join(', ')}
              onPress={() => router.push({ pathname: '/program/document/[doc]', params: { doc: String(item.id) } })}
              testID={`document-${item.id}`}
              style={({ pressed }) => [styles.row, { borderColor: colors.line, backgroundColor: pressed ? colors.surface2 : colors.surface }]}>
              <View style={[styles.tile, { backgroundColor: colors.select }]}>
                <Icon name="doc" size={20} color={colors.selectInk} />
              </View>
              <View style={styles.text}>
                <Text variant="callout" style={styles.strong} numberOfLines={2}>
                  {item.name}
                </Text>
                {detail ? (
                  <Text variant="footnote" tone="inkSoft" numberOfLines={1}>
                    {detail}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          <StateView
            loading={page.loading && !page.data}
            error={page.data ? undefined : page.error}
            empty={{ title: t('reader.noDocuments'), icon: 'doc' }}
            onRetry={() => void page.refresh()}
            testID="documents"
          />
        }
        ListFooterComponent={
          page.data && page.data.total > lines.length ? (
            <Button kind="plain" label={t('reader.more')} onPress={() => setLimit((count) => count + documentPage)} testID="documents-more" />
          ) : undefined
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingHorizontal: space.lg, paddingBottom: space.xxl, gap: space.md, width: '100%', maxWidth: readableWidth, alignSelf: 'center' },
  head: { paddingBottom: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64, paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.card, borderWidth: stroke.thin },
  tile: { width: 40, height: 40, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: space.xs },
  strong: { fontWeight: '600' },
});
