import * as Haptics from 'expo-haptics';
import * as Sharing from 'expo-sharing';
import { useRouter } from 'expo-router';
import { memo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { ApiError, bearerHeaders } from '../../../api/odoo';
import { AppError } from '../../../auth/errors';
import { radius, space, stroke, useTheme, type Colors } from '../../../theme';
import { Button } from '../../../ui/Button';
import { Icon, type IconName } from '../../../ui/icons';
import { Text } from '../../../ui/Text';
import { TextField } from '../../../ui/TextField';
import { notify } from '../../../ui/dialog';
import { downloadForOpening } from '../../chat/files';
import { Zoomable } from '../../chat/ui/media/Zoomable';
import { cardFilePath, pressCard, readCard, readFlowCard } from '../../flow/api';
import {
  cardFrom,
  cardPreview,
  flowKey,
  flowName,
  isEmptyFlow,
  mayAskChange,
  pressesOf,
  shownStatus,
  shownVersion,
  stepNext,
  type CardAct,
  type CardLane,
  type Change,
  type FlowCard,
  type FlowRef,
  type Press,
} from '../../flow/card';
import { useThread, type Place } from './place';

const CHANGES_SHOWN = 6;
const STEPS_SHOWN = 12;
const VERSIONED = ['conflict', 'stale_version', 'newer_version'];
const KNOWN_PROBLEMS = [
  'conflict',
  'stale_version',
  'flow_locked',
  'already_locked',
  'flow_not_found',
  'newer_version',
  'changed_since',
  'not_approver',
  'not_allowed',
  'code_taken',
  'document_missing',
  'nothing_found',
  'unsupported_media',
];

type Busy = CardAct | 'reload' | 'share' | null;

function glyphOf(card: FlowCard): IconName {
  switch (card.kind) {
    case 'change':
      return 'edit';
    case 'create':
      return 'add';
    case 'import':
      return 'file';
    case 'lock':
      return card.state === 'applied' ? 'lock' : 'lockOpen';
    case 'export':
      return 'download';
    default:
      return 'steps';
  }
}

function toneOf(card: FlowCard, colors: Colors): { fill: string; ink: string } {
  if (card.problem) return { fill: colors.warnBand, ink: colors.warnInk };
  if (card.kind === 'flow') return { fill: colors.surface2, ink: colors.inkSoft };
  if (card.state === 'applied') return { fill: colors.okBand, ink: colors.okInk };
  if (card.state === 'waiting') return { fill: colors.select, ink: colors.selectInk };
  return { fill: colors.surface2, ink: colors.inkSoft };
}

function useWords() {
  const { t } = useTranslation();
  const problemText = (card: FlowCard, local: string | null): string => {
    const problem = local ? { code: local, since: null, now: null, message: '', refused: '' } : card.problem;
    if (!problem) return '';
    if (VERSIONED.includes(problem.code) && problem.since !== null && problem.now !== null) {
      return `${t(`discovery.flowCard.problem.${problem.code}` as never)} ${t('discovery.flowCard.problem.versions', { since: problem.since, now: problem.now })}`;
    }
    if (problem.message) return problem.message;
    if (KNOWN_PROBLEMS.includes(problem.code)) return t(`discovery.flowCard.problem.${problem.code}` as never);
    return t('discovery.flowCard.problem.refused', { code: problem.code });
  };
  const changeText = (change: Change): string => {
    const no = change.no ?? '-';
    const link = { yes: t('discovery.flowCard.link.yes'), no: t('discovery.flowCard.link.no'), exception: t('discovery.flowCard.link.exception') } as Record<string, string>;
    switch (change.what) {
      case 'step_added':
      case 'step_removed':
        return t('discovery.flowCard.changeText.stepIn', { no, text: change.text, lane: change.lane || '-' });
      case 'step_moved':
        return t('discovery.flowCard.changeText.stepMoved', { no, text: change.text, before: change.before || '-', lane: change.lane || '-' });
      case 'step_changed':
        return change.before && change.before !== change.text
          ? t('discovery.flowCard.changeText.stepBecomes', { no, before: change.before, text: change.text })
          : t('discovery.flowCard.changeText.step', { no, text: change.text });
      case 'step_explained':
        return t('discovery.flowCard.changeText.step', { no, text: change.text });
      case 'link_added':
      case 'link_removed': {
        const word = link[change.linkKind] ?? change.label;
        return t('discovery.flowCard.changeText.link', { no, to: change.to || '-', label: word ? ` (${word})` : '' });
      }
      case 'lane_changed':
        return t('discovery.flowCard.changeText.laneBecomes', { before: change.before || '-', lane: change.lane });
      case 'lane_added':
      case 'lane_removed':
        return change.lane;
      default:
        return [change.before, change.after].filter(Boolean).join(' \u2192 ');
    }
  };
  const changeWord = (change: Change): string => t(`discovery.flowCard.change.${change.what}` as never, { defaultValue: change.what });
  const metaLine = (card: FlowCard): string => {
    const parts: string[] = [];
    const status = shownStatus(card);
    if (status) parts.push(t(`discovery.flowCard.status.${status}` as never, { defaultValue: status }));
    const version = shownVersion(card);
    if (version !== null) parts.push(t('discovery.flowCard.version', { version }));
    const counts = cardPreview(card)?.counts;
    if (counts) parts.push(countsLine(counts));
    return parts.join(' \u00b7 ');
  };
  const countsLine = (counts: { lanes: number; steps: number; decisions: number }): string =>
    [
      t('discovery.flowCard.lanes', { count: counts.lanes }),
      t('discovery.flowCard.steps', { count: counts.steps }),
      t('discovery.flowCard.decisions', { count: counts.decisions }),
    ].join(', ');
  const pressLabel = (press: Press): string =>
    press.label === 'lock' ? t('discovery.flowCard.press.lock', { version: press.version ?? 0 }) : t(`discovery.flowCard.press.${press.label}` as never);
  const decidedLine = (card: FlowCard): string => {
    if (!card.decidedBy || card.state === 'waiting') return '';
    const key = card.kind === 'lock' ? { applied: 'locked', undone: 'unlocked', dismissed: 'dismissed' }[card.state] : { applied: 'applied', undone: 'undone', dismissed: 'dismissed' }[card.state];
    return key ? t(`discovery.flowCard.decided.${key}` as never, { name: card.decidedBy }) : '';
  };
  const lockLine = (card: FlowCard): string => {
    const lock = card.lock;
    if (!lock || card.state !== 'waiting' || lock.youMay) return '';
    const names = lock.approvers.map((person) => (person.role ? `${person.name} (${person.role})` : person.name));
    return names.length ? t('discovery.flowCard.lockOnly', { names: names.join(', ') }) : t('discovery.flowCard.lockNobody');
  };
  const importRead = (card: FlowCard): string => {
    const part = card.import;
    if (!part) return '';
    if (part.read.length) return part.read.map((row) => t('discovery.flowCard.import.read', { name: row.name, pages: row.pages.join(', ') })).join('; ');
    return part.pages.length ? t('discovery.flowCard.import.pages', { pages: part.pages.join(', ') }) : t('discovery.flowCard.import.firstPages');
  };
  return { t, problemText, changeText, changeWord, metaLine, countsLine, pressLabel, decidedLine, lockLine, importRead };
}

function Lanes({ lanes, explain, testID }: { lanes: CardLane[]; explain: boolean; testID: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(0);
  const words = { end: t('discovery.flowCard.link.end'), yes: t('discovery.flowCard.link.yes'), no: t('discovery.flowCard.link.no'), exception: t('discovery.flowCard.link.exception') };
  const markFill = { added: colors.okBand, changed: colors.infoBand, moved: colors.warnBand, '': 'transparent' } as const;
  const markInk = { added: colors.okInk, changed: colors.infoInk, moved: colors.warnInk, '': colors.inkSoft } as const;
  const measureWidth = (event: LayoutChangeEvent) => {
    const next = Math.floor(event.nativeEvent.layout.width);
    setWidth((previous) => (Math.abs(previous - next) > 1 ? next : previous));
  };
  const measureHeight = (event: LayoutChangeEvent) => {
    const next = Math.ceil(event.nativeEvent.layout.height);
    setHeight((previous) => (Math.abs(previous - next) > 1 ? next : previous));
  };
  const budget = { left: STEPS_SHOWN };
  const shown = lanes
    .map((lane) => {
      const steps = lane.steps.slice(0, Math.max(0, budget.left));
      budget.left -= steps.length;
      return { ...lane, steps };
    })
    .filter((lane) => lane.steps.length || lane.name);
  const hidden = Math.max(0, lanes.reduce((total, lane) => total + lane.steps.length, 0) - STEPS_SHOWN);
  const drawn = (
    <View style={[styles.lanes, width ? { width } : null]} onLayout={measureHeight} testID={testID}>
      {shown.map((lane, laneIndex) => (
        <View key={lane.id || laneIndex} style={[styles.lane, { borderColor: colors.line }]}>
          <Text variant="callout" style={styles.laneName}>
            {lane.name || '-'}
            {lane.role && lane.role !== lane.name ? (
              <Text variant="footnote" tone="inkSoft">
                {`  ${lane.role}`}
              </Text>
            ) : null}
          </Text>
          {lane.steps.map((step) => {
            const terminal = step.kind === 'start' || step.kind === 'end';
            const next = stepNext(step, words);
            return (
              <View key={step.id} style={[styles.step, { backgroundColor: markFill[step.mark] }]} testID={`${testID}-step-${step.id}`}>
                <View
                  style={[
                    styles.no,
                    step.kind === 'decision' ? styles.decision : null,
                    { borderColor: step.kind === 'decision' ? colors.warnInk : colors.lineStrong, backgroundColor: colors.surface },
                  ]}>
                  {terminal ? (
                    <Icon name={step.kind === 'start' ? 'play' : 'stop'} size={16} color={colors.inkSoft} />
                  ) : (
                    <Text variant="footnote" style={styles.noText}>
                      {step.no ?? ''}
                    </Text>
                  )}
                </View>
                <View style={styles.stepBody}>
                  <Text>{step.text || t(`flow.kind.${step.kind}` as never, { defaultValue: step.kind })}</Text>
                  {step.mark ? (
                    <Text variant="footnote" style={{ color: markInk[step.mark] }}>
                      {t(`discovery.flowCard.mark.${step.mark}` as never)}
                    </Text>
                  ) : null}
                  {step.system === 'external' && step.systemName ? (
                    <Text variant="footnote" tone="inkSoft">
                      {step.systemName}
                    </Text>
                  ) : null}
                  {next ? (
                    <Text variant="footnote" tone="inkSoft">
                      {`\u2192 ${next}`}
                    </Text>
                  ) : null}
                  {explain && step.explained ? (
                    <Text variant="footnote" tone="inkSoft" selectable>
                      {step.explanation}
                    </Text>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      ))}
      {hidden > 0 ? (
        <Text variant="footnote" tone="inkSoft" testID={`${testID}-more-steps`}>
          {t('discovery.flowCard.moreSteps', { count: hidden })}
        </Text>
      ) : null}
    </View>
  );
  return (
    <View style={styles.zoomFrame} onLayout={measureWidth} accessibilityHint={t('discovery.flowCard.pinch')}>
      {width && height ? (
        <Zoomable width={width} height={height} testID={`${testID}-zoom`}>
          {drawn}
        </Zoomable>
      ) : (
        drawn
      )}
    </View>
  );
}

function Line({ icon, tone, children, alert }: { icon: IconName; tone: 'inkSoft' | 'warnInk' | 'dangerInk'; children: ReactNode; alert?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={styles.line} accessibilityRole={alert ? 'alert' : undefined}>
      <Icon name={icon} size={16} color={colors[tone]} />
      <View style={styles.lineText}>{children}</View>
    </View>
  );
}

export const FlowCardView = memo(function FlowCardView({ target, place, said = '' }: { target: FlowRef; place: Place | null; said?: string }) {
  const words = useWords();
  const { t } = words;
  const { colors } = useTheme();
  const router = useRouter();
  const { account, onReply } = useThread();
  const key = flowKey(target);
  const raw = place?.reads?.flows?.[key];
  const [card, setCard] = useState<FlowCard | null>(() => cardFrom(raw));
  const [busy, setBusy] = useState<Busy>(null);
  const inFlight = useRef(false);
  const [failed, setFailed] = useState(false);
  const [local, setLocal] = useState<string | null>(null);
  const [explain, setExplain] = useState(false);
  const [allChanges, setAllChanges] = useState(false);
  const [asking, setAsking] = useState(false);
  const [draft, setDraft] = useState('');

  const [seen, setSeen] = useState(raw);
  if (raw !== seen) {
    setSeen(raw);
    const fresh = cardFrom(raw);
    if (fresh) setCard(fresh);
  }

  const run = async (kind: Exclude<Busy, null>, work: () => Promise<FlowCard>) => {
    if (inFlight.current || !account) return;
    inFlight.current = true;
    setBusy(kind);
    setFailed(false);
    setLocal(null);
    try {
      const next = await work();
      setCard(next);
      if (kind !== 'reload') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'card_not_found') setCard(null);
      else if (error instanceof ApiError && error.code !== 'server' && error.code !== 'unknown') setLocal(error.code);
      else if (!(error instanceof AppError) || error.code !== 'sessionEnded') setFailed(true);
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  };

  const reload = () =>
    run('reload', () => (account ? ('card' in target ? readCard(account, target.card) : readFlowCard(account, target.flow, target.version)) : Promise.reject(new Error('signedOut'))));

  const press = (one: Press) => {
    if (!card || !account) return;
    void run(one.act, () => pressCard(account, card.id, one.act, one.latest));
  };

  const share = async () => {
    const file = card?.export?.file;
    if (!card || !file || !account || inFlight.current) return;
    inFlight.current = true;
    setBusy('share');
    try {
      const headers = await bearerHeaders(account);
      const saved = await downloadForOpening({ accountId: account.id, attachmentId: file.id, checksum: `flow-card-${card.id}-${file.size}` }, `${account.origin}${cardFilePath(card.id)}`, file.name, headers, true);
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(saved.uri, { mimeType: 'application/pdf', dialogTitle: file.name });
      else notify(t('flow.shareUnavailable'));
    } catch {
      notify(t('discovery.flowCard.shareFailed'));
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  };

  const send = () => {
    const text = draft.trim();
    if (!text || !onReply) return;
    onReply(text);
    setDraft('');
    setAsking(false);
  };

  const open = () => {
    if (!card?.flow) return;
    router.push({ pathname: '/program/[id]/flow/[flow]', params: { id: String(card.programmeId), flow: String(card.flow.id) } });
  };

  const testID = `flow-card-${key.replace(/,/g, '-')}`;

  if (!card) {
    return (
      <View style={[styles.card, { borderColor: colors.line, backgroundColor: colors.surface }]} testID={`${testID}-unread`}>
        <Line icon="alert" tone="inkSoft">
          <Text tone="inkSoft">{t('discovery.flowCard.unread')}</Text>
        </Line>
        {account ? (
          <Button kind="secondary" label={busy === 'reload' ? t('discovery.flowCard.busy.reload') : t('discovery.flowCard.tryAgain')} busy={busy === 'reload'} onPress={() => void reload()} testID={`${testID}-retry`} />
        ) : null}
        {failed ? (
          <Text variant="footnote" tone="dangerInk" accessibilityRole="alert">
            {t('discovery.flowCard.failed')}
          </Text>
        ) : null}
      </View>
    );
  }

  const tone = toneOf(card, colors);
  const preview = cardPreview(card);
  const lanes = preview ? preview.lanes.filter((lane) => lane.steps.length || lane.name) : [];
  const changes = card.proposal?.changes ?? [];
  const shownChanges = allChanges ? changes : changes.slice(0, CHANGES_SHOWN);
  const hidden = changes.length - shownChanges.length;
  const problem = words.problemText(card, local);
  const presses = pressesOf(card);
  const canAsk = mayAskChange(card) && Boolean(onReply);
  const counts = preview?.counts;
  const canExplain = Boolean(counts && counts.steps > counts.unexplained);
  const unexplained = counts && counts.steps && counts.unexplained ? t('discovery.flowCard.unexplained', { count: counts.unexplained }) : '';
  const lockLine = words.lockLine(card);
  const decided = words.decidedLine(card);
  const name = flowName(card);
  const settled = card.kind !== 'flow' && card.state !== 'waiting';

  return (
    <View
      style={[styles.card, { borderColor: card.problem ? colors.warnInk : colors.line, backgroundColor: settled ? colors.surface2 : colors.surface }]}
      testID={testID}
      accessibilityState={{ busy: busy !== null }}>
      <View style={styles.head}>
        <View style={[styles.glyph, { backgroundColor: tone.fill }]}>
          <Icon name={glyphOf(card)} size={20} color={tone.ink} />
        </View>
        <View style={styles.heading}>
          <Text variant="headline" accessibilityRole="header">
            {t(`discovery.flowCard.kind.${card.kind}` as never)}
            {name ? <Text tone="inkSoft">{`  ${name}`}</Text> : null}
          </Text>
          {words.metaLine(card) ? (
            <Text variant="footnote" tone="inkSoft" testID={`${testID}-meta`}>
              {words.metaLine(card)}
            </Text>
          ) : null}
        </View>
      </View>
      {card.summary || said ? <Text selectable>{card.summary || said}</Text> : null}
      {problem ? (
        <View style={[styles.problem, { backgroundColor: colors.warnBand }]} testID={`${testID}-problem`}>
          <Line icon="alert" tone="warnInk">
            <Text tone="warnInk">{problem}</Text>
          </Line>
        </View>
      ) : null}
      {shownChanges.length ? (
        <View style={styles.changes} testID={`${testID}-changes`}>
          {shownChanges.map((change, index) => (
            <View key={index} style={styles.change}>
              <Text variant="footnote" style={[styles.changeWord, { color: colors.inkSoft }]}>
                {words.changeWord(change)}
              </Text>
              <Text style={styles.changeText}>{words.changeText(change)}</Text>
            </View>
          ))}
          {hidden > 0 ? <Button kind="plain" label={t('discovery.flowCard.moreChanges', { count: hidden })} onPress={() => setAllChanges(true)} testID={`${testID}-more`} /> : null}
        </View>
      ) : null}
      {card.import ? (
        <View style={styles.gap} testID={`${testID}-sources`}>
          {card.import.sources.map((source) => (
            <Line key={source.id} icon="doc" tone="inkSoft">
              <Text>{source.name}</Text>
            </Line>
          ))}
          <Line icon="file" tone="inkSoft">
            <Text tone="inkSoft">{words.importRead(card)}</Text>
          </Line>
          {card.import.flows.map((found) => (
            <View key={found.id} style={[styles.found, { borderColor: colors.line }]}>
              <Text variant="callout">{[found.code, found.title].filter(Boolean).join(' \u00b7 ')}</Text>
              <Text variant="footnote" tone="inkSoft">
                {words.countsLine(found)}
              </Text>
            </View>
          ))}
          {card.import.warnings.map((warning, index) => (
            <Line key={index} icon="alert" tone="inkSoft">
              <Text variant="footnote" tone="inkSoft">
                {warning}
              </Text>
            </Line>
          ))}
        </View>
      ) : null}
      {isEmptyFlow(card) ? (
        <Text tone="inkSoft" testID={`${testID}-empty`}>
          {t('discovery.flowCard.empty')}
        </Text>
      ) : lanes.length ? (
        <Lanes lanes={lanes} explain={explain} testID={`${testID}-lanes`} />
      ) : null}
      {unexplained ? (
        <Text variant="footnote" tone="inkSoft">
          {unexplained}
        </Text>
      ) : null}
      {lockLine ? (
        <Line icon="people" tone="inkSoft">
          <Text variant="footnote" tone="inkSoft">
            {lockLine}
          </Text>
        </Line>
      ) : null}
      {card.export?.file ? (
        <View style={[styles.file, { borderColor: colors.line }]} testID={`${testID}-file`}>
          <Line icon="doc" tone="inkSoft">
            <Text variant="callout">{card.export.file.name}</Text>
            <Text variant="footnote" tone="inkSoft">
              {t('discovery.flowCard.pages', { count: card.export.file.pages, paper: card.export.paper })}
            </Text>
          </Line>
          <Button label={t('discovery.flowCard.share')} busy={busy === 'share'} disabled={busy !== null} onPress={() => void share()} testID={`${testID}-share`} />
        </View>
      ) : null}
      {asking ? (
        <View style={styles.gap}>
          <TextField
            label={t('discovery.flowCard.ask.label')}
            placeholder={t('discovery.flowCard.ask.placeholder')}
            value={draft}
            onChangeText={setDraft}
            multiline
            autoFocus
            testID={`${testID}-ask`}
          />
          <View style={styles.acts}>
            <Button label={t('discovery.flowCard.ask.send')} disabled={!draft.trim()} onPress={send} style={styles.act} testID={`${testID}-send`} />
            <Button kind="secondary" label={t('discovery.flowCard.ask.cancel')} onPress={() => setAsking(false)} style={styles.act} />
          </View>
        </View>
      ) : null}
      {presses.length || (canAsk && !asking) || canExplain || card.may.open ? (
        <View style={styles.acts}>
          {presses.map((one) => (
            <Button
              key={`${one.act}-${one.latest}`}
              kind={one.main ? 'primary' : 'secondary'}
              label={busy === one.act ? t(`discovery.flowCard.busy.${one.act}` as never) : words.pressLabel(one)}
              busy={busy === one.act}
              disabled={busy !== null || !account}
              onPress={() => press(one)}
              style={styles.act}
              testID={`${testID}-${one.label}`}
            />
          ))}
          {canAsk && !asking ? (
            <Button kind="secondary" label={t('discovery.flowCard.press.change')} disabled={busy !== null} onPress={() => setAsking(true)} style={styles.act} testID={`${testID}-change`} />
          ) : null}
          {canExplain ? (
            <Button
              kind="plain"
              label={explain ? t('discovery.flowCard.press.hideExplain') : t('discovery.flowCard.press.explain')}
              onPress={() => setExplain((previous) => !previous)}
              accessibilityState={{ selected: explain }}
              style={styles.act}
              testID={`${testID}-explain`}
            />
          ) : null}
          {card.may.open && card.flow ? <Button kind="plain" label={t('discovery.flowCard.press.open')} onPress={open} style={styles.act} testID={`${testID}-open`} /> : null}
        </View>
      ) : null}
      {failed ? (
        <View style={[styles.problem, { backgroundColor: colors.dangerBand }]} testID={`${testID}-failed`}>
          <Line icon="cloudOff" tone="dangerInk" alert>
            <Text tone="dangerInk">{t('discovery.flowCard.failed')}</Text>
          </Line>
          <Button kind="plain" label={t('discovery.flowCard.readAgain')} disabled={busy !== null} onPress={() => void reload()} testID={`${testID}-reload`} />
        </View>
      ) : null}
      {decided ? (
        <Text variant="footnote" tone={card.state === 'applied' ? 'okInk' : 'inkSoft'} testID={`${testID}-decided`}>
          {decided}
        </Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  card: { borderWidth: stroke.thin, borderRadius: radius.card, padding: space.lg, gap: space.md },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  glyph: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  heading: { flex: 1, gap: 2 },
  problem: { borderRadius: radius.md, padding: space.md, gap: space.xs },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  lineText: { flex: 1, gap: 2 },
  gap: { gap: space.sm },
  changes: { gap: space.sm },
  change: { flexDirection: 'row', gap: space.sm, alignItems: 'baseline' },
  changeWord: { minWidth: 72 },
  changeText: { flex: 1 },
  found: { borderWidth: stroke.thin, borderRadius: radius.md, padding: space.md, gap: 2 },
  zoomFrame: { overflow: 'hidden' },
  lanes: { gap: space.sm },
  lane: { borderWidth: stroke.thin, borderRadius: radius.md, padding: space.md, gap: space.sm },
  laneName: { fontWeight: '600' },
  step: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start', borderRadius: radius.sm, paddingVertical: space.xs, paddingHorizontal: space.xs },
  no: { width: 28, height: 28, borderRadius: 14, borderWidth: stroke.thin, alignItems: 'center', justifyContent: 'center' },
  decision: { borderRadius: radius.sm },
  noText: { fontWeight: '600' },
  stepBody: { flex: 1, gap: 2 },
  file: { borderWidth: stroke.thin, borderRadius: radius.md, padding: space.md, gap: space.md },
  acts: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  act: { flexGrow: 1, flexBasis: 140 },
});
