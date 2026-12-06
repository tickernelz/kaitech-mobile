import { useRouter } from 'expo-router';
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Animated, StyleSheet, View, type FlatList, type FlatListProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { invalidate, update } from '../../api/resource';
import { useSession } from '../../auth/session';
import { radius, space, stroke, useTheme } from '../../theme';
import { Chip, StateView } from '../../ui/Blocks';
import { Button } from '../../ui/Button';
import { ChoiceSheet } from '../../ui/ChoiceSheet';
import { haptic } from '../../ui/haptic';
import { Icon } from '../../ui/icons';
import { IconButton } from '../../ui/IconButton';
import { useBottomInset } from '../../ui/insets';
import { Pressable } from '../../ui/Pressable';
import { PushHeader } from '../../ui/PushHeader';
import { SearchField } from '../../ui/SearchField';
import { Sheet } from '../../ui/Sheet';
import { Text } from '../../ui/Text';
import { TextField } from '../../ui/TextField';
import { showNotice } from '../../ui/undo';
import { detailPath, listPath, reasonMax, reasonMin, requestRevision, type Clause, type Contract } from './api';
import { useContract } from './DetailScreen';
import { contractError } from './errors';
import { clauseMatches, revisionReason } from './format';
import { ActionBar, DataRow, Group, Note } from './parts';

const wholeDocument = '';

export function signHref(id: number) {
  return { pathname: '/contracts/[id]/sign' as const, params: { id: String(id), consent: '1' } };
}

export function ReadScreen({ id }: { id: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const contract = useContract(id);
  const data = contract.data;
  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="contract-read">
      {data ? (
        <Reader contract={data} />
      ) : (
        <>
          <PushHeader title={t('contracts.title')} fallback="/contracts" />
          <StateView loading={contract.loading || contract.error === undefined} error={contract.error} onRetry={() => void contract.refresh()} testID="contract-read" />
        </>
      )}
    </SafeAreaView>
  );
}

function Reader({ contract }: { contract: Contract }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const list = useRef<FlatList<Clause>>(null);
  const [shown, setShown] = useState(1);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [hit, setHit] = useState(0);
  const [sheet, setSheet] = useState<'revision' | 'pick' | 'consent' | null>(null);
  const [part, setPart] = useState(wholeDocument);
  const [note, setNote] = useState('');
  const [scroll] = useState(() => new Animated.Value(0));
  const [room, setRoom] = useState({ content: 0, frame: 0 });
  const bottom = useBottomInset(space.lg);
  const clauses = contract.clauses;
  const matches = useMemo(() => clauseMatches(clauses, query), [clauses, query]);
  const total = clauses.length;
  const reach = Math.max(1, room.content - room.frame);
  const progress = scroll.interpolate({ inputRange: [0, reach], outputRange: [0, 1], extrapolate: 'clamp' });
  const asking = contract.may.requestRevision;
  const signing = contract.may.sign;

  const onViewable = useCallback<NonNullable<FlatListProps<Clause>['onViewableItemsChanged']>>(({ viewableItems }) => {
    const top = viewableItems.find((token) => token.index !== null);
    if (top?.index != null) setShown(top.index + 1);
  }, []);

  const jump = useCallback((next: number) => {
    const index = matches[next];
    if (index === undefined) return;
    setHit(next);
    list.current?.scrollToIndex({ index, viewPosition: 0, animated: true });
  }, [matches]);

  const renderItem = useCallback(
    ({ item, index }: { item: Clause; index: number }) => <ClauseBlock clause={item} first={index === 0} query={searching ? query : ''} />,
    [searching, query],
  );

  return (
    <>
      <PushHeader
        title={contract.number || contract.kindLabel}
        subtitle={total ? t('contracts.clauseOf', { shown: Math.min(shown, total), total }) : undefined}
        fallback="/contracts"
        actions={total ? <IconButton icon={searching ? 'close' : 'search'} label={t(searching ? 'contracts.searchClose' : 'contracts.search')} onPress={() => { setSearching((on) => !on); setQuery(''); setHit(0); }} testID="contract-search-toggle" /> : undefined}
      />
      <View style={[styles.track, { backgroundColor: colors.surface2 }]} importantForAccessibility="no-hide-descendants">
        <Animated.View style={[styles.bar, { backgroundColor: colors.primary, transform: [{ scaleX: progress }] }]} testID="contract-progress" />
      </View>
      {searching ? (
        <View style={styles.search}>
          <SearchField
            label={t('contracts.searchLabel')}
            value={query}
            autoFocus
            returnKeyType="search"
            onChangeText={(next) => { setQuery(next); setHit(0); }}
            onSubmitEditing={() => jump(matches.length ? (hit + 1) % matches.length : 0)}
            style={styles.fill}
            testID="contract-search"
          />
          {query.trim() ? (
            <Text variant="footnote" tone="inkSoft" accessibilityLiveRegion="polite" testID="contract-search-count">
              {matches.length ? t('contracts.hitOf', { hit: hit + 1, total: matches.length }) : t('contracts.noHit')}
            </Text>
          ) : null}
          {matches.length > 1 ? <IconButton icon="chevronDown" label={t('contracts.nextHit')} onPress={() => jump((hit + 1) % matches.length)} testID="contract-search-next" /> : null}
        </View>
      ) : null}
      {total ? (
        <Animated.FlatList
          ref={list}
          data={clauses}
          keyExtractor={(clause) => String(clause.id)}
          renderItem={renderItem}
          contentContainerStyle={[styles.page, { paddingBottom: asking || signing ? space.md : bottom }]}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scroll } } }], { useNativeDriver: true })}
          scrollEventThrottle={16}
          onLayout={(event) => { const frame = event.nativeEvent.layout.height; setRoom((was) => (was.frame === frame ? was : { ...was, frame })); }}
          onContentSizeChange={(_, content) => setRoom((was) => (was.content === content ? was : { ...was, content }))}
          onViewableItemsChanged={onViewable}
          viewabilityConfig={viewability}
          onScrollToIndexFailed={({ index, averageItemLength }) => list.current?.scrollToOffset({ offset: index * averageItemLength, animated: true })}
          ListFooterComponent={<Signatures contract={contract} />}
          initialNumToRender={8}
          windowSize={7}
          keyboardShouldPersistTaps="handled"
          testID="contract-clauses"
        />
      ) : (
        <StateView empty={{ title: t('contracts.noClauses'), icon: 'doc' }} testID="contract-clauses" />
      )}
      {asking || signing ? (
        <ActionBar testID="contract-read-actions">
          {asking ? <Button kind="outline" label={t('contracts.askRevision')} onPress={() => setSheet('revision')} style={styles.fill} testID="contract-ask-revision" /> : null}
          {signing ? <Button kind="primary" icon="contract" label={t('contracts.sign')} onPress={() => setSheet('consent')} style={styles.fill} testID="contract-sign" /> : null}
        </ActionBar>
      ) : null}
      {sheet === 'revision' ? (
        <RevisionSheet contract={contract} part={part} note={note} onNote={setNote} onPick={() => setSheet('pick')} onClose={() => setSheet(null)} />
      ) : null}
      {sheet === 'pick' ? (
        <ChoiceSheet
          title={t('contracts.part')}
          options={[{ value: wholeDocument, label: t('contracts.wholeDocument') }, ...clauses.map((clause) => ({ value: String(clause.id), label: clauseLabel(clause) }))]}
          value={part}
          searchable={clauses.length > 8}
          onPick={(value) => { setPart(value); setSheet('revision'); }}
          onClose={() => setSheet('revision')}
          testID="contract-part-sheet"
        />
      ) : null}
      {sheet === 'consent' ? (
        <ConsentSheet
          contract={contract}
          onClose={() => setSheet(null)}
          onNext={() => {
            setSheet(null);
            router.push(signHref(contract.id));
          }}
        />
      ) : null}
    </>
  );
}

const viewability = { itemVisiblePercentThreshold: 10 };

export function clauseLabel(clause: Clause): string {
  return clause.title ? `${clause.number}. ${clause.title}` : String(clause.number);
}

function marked(text: string, query: string): { text: string; hit: boolean }[] {
  const said = query.trim().toLowerCase();
  if (!said) return [{ text, hit: false }];
  const out: { text: string; hit: boolean }[] = [];
  const lower = text.toLowerCase();
  let from = 0;
  for (let at = lower.indexOf(said); at !== -1; at = lower.indexOf(said, at + said.length)) {
    if (at > from) out.push({ text: text.slice(from, at), hit: false });
    out.push({ text: text.slice(at, at + said.length), hit: true });
    from = at + said.length;
  }
  if (from < text.length) out.push({ text: text.slice(from), hit: false });
  return out;
}

const Marked = memo(function Marked({ text, query, variant }: { text: string; query: string; variant: 'row' | 'body' }) {
  const { colors } = useTheme();
  return (
    <Text variant={variant} selectable>
      {marked(text, query).map((piece, index) =>
        piece.hit ? (
          <Text key={index} variant={variant} style={{ backgroundColor: colors.select, color: colors.selectInk }}>
            {piece.text}
          </Text>
        ) : (
          piece.text
        ),
      )}
    </Text>
  );
});

const ClauseBlock = memo(function ClauseBlock({ clause, first, query }: { clause: Clause; first: boolean; query: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const heading = clause.title ? t('contracts.clauseTitle', { number: clause.number, title: clause.title }) : t('contracts.clauseNumber', { number: clause.number });
  return (
    <View style={[styles.clause, { backgroundColor: colors.surface, borderColor: colors.line }, first && styles.clauseFirst]} testID={`contract-clause-${clause.number}`}>
      <View accessibilityRole="header">
        <Marked text={heading} query={query} variant="row" />
      </View>
      {clause.body ? <Marked text={clause.body} query={query} variant="body" /> : null}
    </View>
  );
});

function Signatures({ contract }: { contract: Contract }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={[styles.signatures, { backgroundColor: colors.surface, borderColor: colors.line }]} testID="contract-parties">
      {contract.parties.map((party) => (
        <View key={party.side} style={styles.party} accessible accessibilityLabel={[party.label, party.name, partyState(party.state, t)].join(', ')}>
          <Text variant="footnote" tone="inkSoft">
            {party.label}
          </Text>
          <Text variant="button" style={styles.partyName}>
            {party.title || party.name}
          </Text>
          {party.state === 'pending' ? <Chip label={t('contracts.notYet')} tone="warn" /> : <Text variant="footnote" tone="inkSoft">{partyState(party.state, t)}</Text>}
        </View>
      ))}
    </View>
  );
}

function partyState(state: Contract['parties'][number]['state'], t: TFunction): string {
  return t(state === 'approved' ? 'contracts.partyApproved' : state === 'signed' ? 'contracts.partySigned' : 'contracts.notYet');
}

function RevisionSheet({ contract, part, note, onNote, onPick, onClose }: { contract: Contract; part: string; note: string; onNote: (next: string) => void; onPick: () => void; onClose: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { active } = useSession();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const clause = contract.clauses.find((one) => String(one.id) === part) ?? null;
  const reason = revisionReason(clause, note);
  const room = reasonMax - (clause ? revisionReason(clause, '').length + 2 : 0);
  const send = async () => {
    if (!active || busy) return;
    if (note.trim().length < reasonMin || reason.length > reasonMax) {
      setFailure(t(note.trim().length < reasonMin ? 'contracts.reasonShort' : 'contracts.reasonLong', { min: reasonMin, max: reasonMax }));
      haptic.error();
      return;
    }
    setBusy(true);
    setFailure(null);
    try {
      const next = await requestRevision(active, contract.id, reason);
      update<Contract>(`${active.id}:${detailPath(contract.id)}`, () => next);
      invalidate(`${active.id}:${listPath}`);
      haptic.send();
      showNotice(t('contracts.revisionSent'));
      onClose();
    } catch (error) {
      haptic.error();
      setFailure(contractError(error, t));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      title={t('contracts.revisionTitle')}
      onClose={onClose}
      gap={space.x14}
      testID="contract-revision-sheet"
      footer={<Button label={t('contracts.sendToHr')} onPress={() => void send()} busy={busy} testID="contract-revision-send" />}>
      <View style={styles.sheetBody}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('contracts.part')}, ${clause ? clauseLabel(clause) : t('contracts.wholeDocument')}`}
          onPress={onPick}
          style={[styles.picker, { backgroundColor: colors.surface, borderColor: colors.line }]}
          testID="contract-revision-part">
          <View style={styles.fill}>
            <Text variant="label" tone="inkSoft">
              {t('contracts.part')}
            </Text>
            <Text variant="bodyStrong" numberOfLines={2}>
              {clause ? clauseLabel(clause) : t('contracts.wholeDocument')}
            </Text>
          </View>
          <Icon name="chevronDown" size={20} color={colors.inkSoft} />
        </Pressable>
        <TextField
          label={t('contracts.note')}
          value={note}
          onChangeText={(next) => { onNote(next); setFailure(null); }}
          multiline
          maxLength={room}
          error={failure}
          style={styles.noteInput}
          testID="contract-revision-note"
        />
        <Note icon="info" text={t('contracts.revisionHint')} />
      </View>
    </Sheet>
  );
}

function ConsentSheet({ contract, onClose, onNext }: { contract: Contract; onClose: () => void; onNext: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [agreed, setAgreed] = useState(false);
  const second = contract.parties.find((party) => party.side === 'second');
  const email = contract.emailMasked;
  return (
    <Sheet
      title={t('contracts.beforeSigning')}
      onClose={onClose}
      gap={space.x14}
      testID="contract-consent-sheet"
      footer={<Button label={t('contracts.next')} disabled={!agreed || !email} onPress={onNext} testID="contract-consent-next" />}>
      <View style={styles.sheetBody}>
        <Text variant="body" tone="inkSoft">
          {t('contracts.recorded')}
        </Text>
        <Group>
          <DataRow first label={t('contracts.name')} value={second?.name ?? ''} />
          <DataRow label={t('contracts.otpEmail')} value={email ?? t('contracts.noEmail')} testID="contract-consent-email" />
          <DataRow label={t('contracts.recordedWhat')} value={t('contracts.recordedValue')} />
        </Group>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: agreed }}
          accessibilityLabel={contract.consentText}
          onPress={() => { haptic.tick(); setAgreed((on) => !on); }}
          style={styles.consent}
          testID="contract-consent-check">
          <View style={[styles.box, agreed ? { backgroundColor: colors.primary, borderColor: colors.primary } : { borderColor: colors.inkSoft }]}>
            {agreed ? <Icon name="check" size={16} color={colors.onPrimary} /> : null}
          </View>
          <Text variant="callout" style={styles.fill}>
            {contract.consentText}
          </Text>
        </Pressable>
        {email ? null : (
          <Text variant="footnote" tone="dangerInk" accessibilityRole="alert" testID="contract-consent-no-email">
            {t('contracts.errors.email_missing')}
          </Text>
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  track: { height: 3, overflow: 'hidden' },
  bar: { height: 3, width: '100%', transformOrigin: 'left' },
  search: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.lg, paddingTop: space.md },
  page: { paddingHorizontal: space.lg, paddingTop: space.md, width: '100%', maxWidth: 720, alignSelf: 'center' },
  clause: { gap: space.x10, paddingHorizontal: space.x20, paddingTop: space.x10, paddingBottom: space.x10, borderLeftWidth: stroke.thin, borderRightWidth: stroke.thin },
  clauseFirst: { borderTopWidth: stroke.thin, borderTopLeftRadius: radius.sm, borderTopRightRadius: radius.sm, paddingTop: space.x20 },
  signatures: { flexDirection: 'row', gap: space.md, paddingHorizontal: space.x20, paddingTop: space.xl, paddingBottom: space.x20, borderLeftWidth: stroke.thin, borderRightWidth: stroke.thin, borderBottomWidth: stroke.thin, borderBottomLeftRadius: radius.sm, borderBottomRightRadius: radius.sm },
  party: { flex: 1, alignItems: 'flex-start' },
  partyName: { marginTop: space.x10 },
  sheetBody: { gap: space.x14 },
  picker: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 60, borderWidth: stroke.thin, borderRadius: radius.field, paddingLeft: space.x14, paddingRight: space.md, paddingVertical: space.sm },
  noteInput: { minHeight: 66, textAlignVertical: 'top' },
  consent: { flexDirection: 'row', alignItems: 'flex-start', gap: space.x10, minHeight: 48 },
  box: { width: 24, height: 24, borderRadius: space.xs, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
