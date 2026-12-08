import { useEffect, useRef, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useOnline } from '../../api/network';
import { radius, space, stroke, useTheme } from '../../theme';
import { Button } from '../../ui/Button';
import { IconButton } from '../../ui/IconButton';
import { Pressable } from '../../ui/Pressable';
import { PushHeader } from '../../ui/PushHeader';
import { Screen } from '../../ui/Screen';
import { Text } from '../../ui/Text';
import { TextField } from '../../ui/TextField';
import { Sheet } from '../../ui/Sheet';
import { ChipChoices } from '../../ui/Chips';
import { Chip, Segmented, StateView } from '../../ui/Blocks';
import { choose, confirm, notify, prompt } from '../../ui/dialog';
import { useResource } from '../../api/resource';
import { streams } from './api';
import { FlowCanvas } from './FlowCanvas';
import { laneById, mayEdit, nextNo, type Lane, type Level, type Step, type StepKind, type StepLink } from './model';
import { neighbors, type Op } from './ops';
import { useFlowDoc, useFlowEditor, useFlowRealtime } from './useFlow';
import { askHref } from './ask';

const kinds: StepKind[] = ['step', 'decision', 'start', 'end'];
const levels: Level[] = ['executive', 'detail', 'swimlane'];

function Field({ name, label, value, commit, multiline }: { name: string; label: string; value: string; commit: (next: string) => void; multiline?: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  const held = useRef({ draft, value, commit });
  useEffect(() => {
    held.current = { draft, value, commit };
  });
  useEffect(
    () => () => {
      const current = held.current;
      if (current.draft !== null && current.draft !== current.value) current.commit(current.draft);
    },
    [],
  );
  return (
    <TextField
      label={label}
      value={draft ?? value}
      onChangeText={setDraft}
      onEndEditing={() => {
        const next = draft;
        setDraft(null);
        if (next !== null && next !== value) commit(next);
      }}
      multiline={multiline}
      testID={`flow-field-${name}`}
    />
  );
}

export function FlowEditorScreen({ id }: { id: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const programme = Number(params.id) > 0 ? Number(params.id) : null;
  const online = useOnline();
  const list = useResource(programme === null ? null : `flow.streams.${programme}`, (account) => streams(account));
  const flow = useFlowDoc(id);
  const doc = flow.data;
  const editor = useFlowEditor(doc ?? null, flow.key, flow.refresh);
  const [level, setLevel] = useState<Level>('detail');
  const [mode, setMode] = useState<'canvas' | 'list'>('canvas');
  const [picked, setPicked] = useState<number | null>(null);
  const [linkFrom, setLinkFrom] = useState<number | null>(null);
  const [lanesOpen, setLanesOpen] = useState(false);
  useFlowRealtime(id, flow.refresh, doc?.flow.version ?? 0);
  const step = doc && picked !== null ? doc.steps.find((item) => item.id === picked) ?? null : null;

  const run = async (ops: Op[], label: string) => Boolean(await editor.apply(ops, label));

  const patch = (field: keyof Step, value: string) => {
    if (!step) return;
    void run([{ op: 'step.update', step_id: step.id, patch: { [field]: value } as never }], t('flow.undoEdit'));
  };

  const add = async () => {
    if (!doc) return;
    const lane = (step ? laneById(doc, step.laneId)?.id : doc.lanes[0]?.id) ?? '';
    const answer = await editor.apply(
      [
        {
          op: 'step.create',
          after_step: step ? step.id : doc.steps.length ? doc.steps[doc.steps.length - 1].id : null,
          lane_id: lane,
          step: { text: '', kind: 'step', system: 'odoo', system_name: '', menu_path: '', explanation: '' },
        },
      ],
      t('flow.undoAdd'),
    );
    const created = answer?.applied.find((item) => item.stepId !== null)?.stepId ?? null;
    if (created !== null) setPicked(created);
  };

  const remove = async () => {
    if (!step) return;
    const sure = await confirm({ title: t('flow.removeTitle'), body: step.text || t('flow.kind.step'), confirm: t('flow.remove'), cancel: t('flow.cancel'), danger: true, icon: 'trash' });
    if (!sure) return;
    const done = await run([{ op: 'step.delete', step_id: step.id }], t('flow.undoRemove'));
    if (done) setPicked(null);
  };

  const pickLane = async () => {
    if (!doc || !step) return;
    const picked = await choose({
      title: t('flow.fieldLane'),
      choices: doc.lanes.map((lane) => ({ key: lane.id, label: lane.role ? `${lane.name} · ${lane.role}` : lane.name })),
      cancel: t('flow.cancel'),
      testID: 'flow-lane-pick',
    });
    if (picked && picked !== step.laneId) move(picked);
  };

  const move = (laneId: string) => {
    if (!doc || !step) return;
    const near = neighbors(doc, step.id);
    void run([{ op: 'step.move', step_id: step.id, lane_id: laneId, after_step: near.before }], t('flow.undoMove'));
  };

  const branchKind = async (): Promise<{ kind: StepLink['kind']; label: string } | null> => {
    const answer = await choose({
      title: t('flow.branchTitle'),
      choices: [
        { key: 'next', label: t('flow.branchNext') },
        { key: 'ya', label: t('flow.branchYes') },
        { key: 'tidak', label: t('flow.branchNo') },
      ],
      cancel: t('flow.cancel'),
      testID: 'flow-branch-label',
    });
    if (answer === 'ya') return { kind: 'yes', label: t('flow.branchYes') };
    if (answer === 'tidak') return { kind: 'no', label: t('flow.branchNo') };
    if (answer === 'next') return { kind: 'flow', label: '' };
    return null;
  };

  const link = async (toStep: number) => {
    if (!doc || !step) return;
    const branch = await branchKind();
    if (branch === null) return;
    void run([{ op: 'link.create', from_step: step.id, to_step: toStep, to_flow: null, label: branch.label, kind: branch.kind }], t('flow.undoLink'));
    setLinkFrom(null);
  };

  const linkFlow = async (toFlow: number, code: string) => {
    if (!doc || !step) return;
    void run([{ op: 'link.create', from_step: step.id, to_step: null, to_flow: toFlow, label: code, kind: 'flow' }], t('flow.undoLink'));
    setLinkFrom(null);
  };

  const unlink = (linkId: number) => {
    void run([{ op: 'link.delete', link_id: linkId }], t('flow.undoUnlink'));
  };

  const askLane = async (lane?: Lane): Promise<{ name: string; role: string } | null> => {
    const name = await prompt({ title: lane ? t('flow.laneRename') : t('flow.laneAdd'), input: { label: t('flow.laneName'), value: lane?.name ?? '', placeholder: t('flow.laneNameHint'), required: true }, confirm: t('flow.laneSave'), cancel: t('flow.cancel'), testID: 'flow-lane-name' });
    if (!name?.trim()) return null;
    const role = await prompt({ title: name.trim(), input: { label: t('flow.laneRole'), value: lane?.role ?? '', placeholder: t('flow.laneRoleHint') }, confirm: t('flow.laneSave'), cancel: t('flow.cancel'), testID: 'flow-lane-role' });
    if (role === null) return null;
    return { name: name.trim(), role: role.trim() };
  };

  const addLane = async () => {
    if (!doc) return;
    const spec = await askLane();
    if (!spec) return;
    void run([{ op: 'lane.create', lane: spec, after_lane: doc.lanes.length ? doc.lanes[doc.lanes.length - 1].id : null }], t('flow.undoLaneAdd'));
  };

  const editLane = async (lane: Lane) => {
    const spec = await askLane(lane);
    if (!spec || (spec.name === lane.name && spec.role === lane.role)) return;
    void run([{ op: 'lane.update', lane_id: lane.id, patch: spec }], t('flow.undoLaneEdit'));
  };

  const removeLane = async (lane: Lane) => {
    if (!doc) return;
    if (doc.steps.some((item) => item.laneId === lane.id)) {
      notify(t('flow.laneNotEmpty'));
      return;
    }
    const sure = await confirm({ title: t('flow.laneRemoveTitle'), body: lane.name, confirm: t('flow.remove'), cancel: t('flow.cancel'), danger: true, icon: 'trash' });
    if (sure) void run([{ op: 'lane.delete', lane_id: lane.id }], t('flow.undoLaneRemove'));
  };

  return (
    <Screen
      testID="flow-editor"
      header={
        <PushHeader
          title={doc ? `${t('flow.edit')} · ${doc.flow.code || doc.flow.title}` : t('flow.edit')}
          subtitle={doc ? t('flow.autoSave') : undefined}
          actions={
            <View style={styles.actions}>
              {doc && programme !== null ? <IconButton icon="bot" label={t('flow.askKaiBot')} onPress={() => router.push(askHref(programme, doc.flow, t))} testID="flow-editor-ask" /> : null}
              <IconButton icon="history" label={t('flow.undo')} disabled={!editor.undoCount || editor.busy} onPress={() => void editor.undo()} testID="flow-undo" />
              <IconButton icon="retry" label={t('flow.redo')} disabled={!editor.redoCount || editor.busy} onPress={() => void editor.redo()} testID="flow-redo" />
              {doc && mayEdit(doc) ? <IconButton icon="table" label={t('flow.lanes')} onPress={() => { setPicked(null); setLanesOpen(true); }} testID="flow-lanes" /> : null}
            </View>
          }
        />
      }>
      {!doc ? (
        <StateView offline={!online && !flow.error} loading={flow.loading || !flow.error} error={flow.error} onRetry={() => void flow.refresh()} testID="flow-editor" />
      ) : !mayEdit(doc) ? (
        <StateView empty={{ title: doc.flow.status === 'locked' ? t('flow.lockedTitle') : t('flow.noEditTitle'), body: t('flow.noEditBody'), icon: 'lock' }} testID="flow-editor" />
      ) : (
        <View style={styles.fill}>
          {editor.notice ? (
            <Pressable accessibilityRole="button" onPress={editor.dismiss} style={[styles.banner, { backgroundColor: colors.warnBand, borderColor: colors.line }]} testID="flow-notice">
              <Text variant="footnote" style={{ color: colors.warnInk }}>
                {t(`flow.notice.${editor.notice}` as never)}
              </Text>
            </Pressable>
          ) : null}
          {editor.conflicts.length ? (
            <View style={[styles.banner, { backgroundColor: colors.dangerBand, borderColor: colors.line }]} testID="flow-conflicts">
              {editor.conflicts.slice(0, 3).map((conflict, index) => (
                <Text key={index} variant="footnote" style={{ color: colors.dangerInk }}>
                  {t('flow.conflict', { field: conflict.field ?? '', mine: conflict.mine, theirs: conflict.theirs })}
                </Text>
              ))}
            </View>
          ) : null}
          <View style={styles.controls}>
            <Segmented options={levels.map((item) => ({ value: item, label: t(`flow.level.${item}` as never) }))} value={level} onChange={setLevel} testID="flow-editor-level" />
            <Segmented options={[{ value: 'canvas', label: t('flow.canvas') }, { value: 'list', label: t('flow.list') }]} value={mode} onChange={setMode} testID="flow-editor-mode" />
          </View>
          {mode === 'canvas' ? (
            <FlowCanvas doc={doc} level={level} selectedId={picked} onSelect={(next) => setPicked(next.id)} editable testID="flow-editor-canvas" />
          ) : (
            <ScrollView contentContainerStyle={styles.listContent} testID="flow-editor-steps">
              {doc.steps.map((item) => (
                <Pressable key={item.id} accessibilityRole="button" onPress={() => setPicked(item.id)} style={[styles.stepRow, { borderColor: colors.line }]} testID={`flow-edit-step-${item.id}`}>
                  <Text variant="label" tone="inkSoft">
                    {item.no === null ? '' : String(item.no)}
                  </Text>
                  <View style={styles.grow}>
                    <Text variant="body">{item.text || t(`flow.kind.${item.kind}` as never)}</Text>
                    <Text variant="footnote" tone="inkSoft">
                      {[laneById(doc, item.laneId)?.name, t(`flow.kind.${item.kind}` as never)].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          )}
          {linkFrom !== null ? (
            <View style={[styles.picker, { backgroundColor: colors.surface, borderColor: colors.line }]} testID="flow-link-picker">
              <Text variant="label" tone="inkSoft">
                {t('flow.pickTarget')}
              </Text>
              <ScrollView style={styles.pickerList}>
                {(list.data?.streams ?? [])
                  .filter((stream) => stream.programmeId === programme)
                  .flatMap((stream) => stream.flows)
                  .filter((row) => row.id !== doc.flow.id)
                  .map((row) => (
                    <Pressable key={`flow-${row.id}`} accessibilityRole="button" onPress={() => void linkFlow(row.id, row.code)} style={[styles.pickerRow, { borderColor: colors.line }]} testID={`flow-link-flow-${row.id}`}>
                      <Text variant="callout" tone="link">
                        {t('flow.linkToFlow', { code: row.code || row.title })}
                      </Text>
                    </Pressable>
                  ))}
                {doc.steps.map((item) => (
                  <Pressable key={item.id} accessibilityRole="button" onPress={() => void link(item.id)} style={[styles.pickerRow, { borderColor: colors.line }]} testID={`flow-link-target-${item.id}`}>
                    <Text variant="callout">
                      {item.no === null ? '' : `${item.no}. `}
                      {item.text || t(`flow.kind.${item.kind}` as never)}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
              <Button kind="secondary" label={t('flow.cancel')} onPress={() => setLinkFrom(null)} />
            </View>
          ) : lanesOpen ? (
            <Sheet
              title={t('flow.lanes')}
              onClose={() => setLanesOpen(false)}
              testID="flow-lanes-sheet"
              footer={<Button kind="secondary" label={t('flow.laneAdd')} onPress={() => void addLane()} testID="flow-lane-add" />}>
              <View style={styles.fields}>
                {doc.lanes.map((lane) => {
                  const count = doc.steps.filter((item) => item.laneId === lane.id).length;
                  return (
                    <View key={lane.id} style={[styles.laneRow, { borderColor: colors.line }]} testID={`flow-lane-row-${lane.id}`}>
                      <Pressable accessibilityRole="button" accessibilityLabel={t('flow.laneRename')} onPress={() => void editLane(lane)} style={styles.grow} testID={`flow-lane-edit-${lane.id}`}>
                        <Text variant="body">{lane.name}</Text>
                        <Text variant="footnote" tone="inkSoft">
                          {[lane.role, t('flow.laneSteps', { count })].filter(Boolean).join(' · ')}
                        </Text>
                      </Pressable>
                      <IconButton icon="trash" label={t('flow.laneRemoveTitle')} disabled={count > 0} onPress={() => void removeLane(lane)} testID={`flow-lane-remove-${lane.id}`} />
                    </View>
                  );
                })}
              </View>
            </Sheet>
          ) : step ? (
            <Sheet
              title={t('flow.stepNumber', { no: step.no ?? nextNo(doc) })}
              onClose={() => setPicked(null)}
              testID="flow-edit-sheet"
              footer={
                <View style={styles.sheetFooter}>
                  <View style={styles.sheetActions}>
                    <IconButton icon="history" label={t('flow.undo')} disabled={!editor.undoCount || editor.busy} onPress={() => void editor.undo()} testID="flow-sheet-undo" />
                    <IconButton icon="retry" label={t('flow.redo')} disabled={!editor.redoCount || editor.busy} onPress={() => void editor.redo()} testID="flow-sheet-redo" />
                    <View style={styles.grow} />
                  </View>
                  <View style={styles.sheetActions}>
                    <Button kind="secondary" label={t('flow.addAfter')} onPress={() => void add()} testID="flow-add-step" />
                    <Button kind="danger" label={t('flow.remove')} onPress={() => void remove()} testID="flow-remove-step" />
                  </View>
                </View>
              }>
              <View style={styles.fields}>
                <Field key={`${step.id}-text`} name="text" label={t('flow.fieldText')} value={step.text} commit={(next) => patch('text', next)} multiline />
                <Field key={`${step.id}-menu`} name="menu" label={t('flow.fieldMenu')} value={step.menuPath} commit={(next) => patch('menuPath', next)} />
                <Field key={`${step.id}-explanation`} name="explanation" label={t('flow.fieldExplanation')} value={step.explanation} commit={(next) => patch('explanation', next)} multiline />
                <View style={styles.chipBlock}>
                  <Text variant="label" tone="inkSoft">
                    {t('flow.fieldKind')}
                  </Text>
                  <ChipChoices role="radio" wrap options={kinds.map((item) => ({ value: item, label: t(`flow.kind.${item}` as never) }))} value={step.kind} onChange={(next) => patch('kind', next)} testID="flow-kind" />
                </View>
                <View style={styles.chipBlock}>
                  <Text variant="label" tone="inkSoft">
                    {t('flow.fieldSystem')}
                  </Text>
                  <ChipChoices
                    role="radio"
                    wrap
                    options={[
                      { value: 'odoo', label: t('flow.system.odoo') },
                      { value: 'external', label: t('flow.system.external') },
                    ]}
                    value={step.system ?? 'odoo'}
                    onChange={(next) => patch('system', next)}
                    testID="flow-system"
                  />
                </View>
                <View style={styles.chipBlock}>
                  <Text variant="label" tone="inkSoft">
                    {t('flow.fieldLane')}
                  </Text>
                  <Pressable accessibilityRole="button" accessibilityLabel={t('flow.laneMove', { name: laneById(doc, step.laneId)?.name ?? '' })} onPress={() => void pickLane()} style={[styles.laneRow, { borderColor: colors.line }]} testID="flow-lane">
                    <View style={styles.grow}>
                      <Text variant="body">{laneById(doc, step.laneId)?.name ?? ''}</Text>
                      {laneById(doc, step.laneId)?.role ? (
                        <Text variant="footnote" tone="inkSoft">
                          {laneById(doc, step.laneId)?.role}
                        </Text>
                      ) : null}
                    </View>
                    <Text variant="callout" tone="link">
                      {t('flow.laneChange')}
                    </Text>
                  </Pressable>
                </View>
                <View style={styles.chipBlock}>
                  <Text variant="label" tone="inkSoft">
                    {t('flow.links')}
                  </Text>
                  {step.links.map((item) => (
                    <View key={item.id} style={styles.linkRow}>
                      <Chip label={item.label || t(`flow.linkKind.${item.kind}` as never)} />
                      <Text variant="footnote" tone="inkSoft" style={styles.grow}>
                        {item.toStep !== null ? doc.steps.find((candidate) => candidate.id === item.toStep)?.text ?? t('flow.stepGone') : t('flow.openFlow', { id: item.toFlow ?? 0 })}
                      </Text>
                      <IconButton icon="trash" label={t('flow.unlink')} onPress={() => unlink(item.id)} testID={`flow-unlink-${item.id}`} />
                    </View>
                  ))}
                  <Button kind="secondary" label={t('flow.addLink')} onPress={() => setLinkFrom(step.id)} testID="flow-add-link" />
                </View>
              </View>
            </Sheet>
          ) : (
            <View style={[styles.emptyBar, { borderTopColor: colors.line }]}>
              <Text variant="callout" tone="inkSoft">
                {t('flow.tapToEdit')}
              </Text>
              <Button label={t('flow.addStep')} onPress={() => void add()} testID="flow-add-first" />
            </View>
          )}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  actions: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1 },
  controls: { paddingHorizontal: space.lg, paddingBottom: space.sm, gap: space.sm },
  listContent: { paddingHorizontal: space.lg, paddingBottom: space.xxl, gap: space.xs },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, minHeight: 56, paddingVertical: space.md, paddingHorizontal: space.md, borderBottomWidth: stroke.thin },
  banner: { marginHorizontal: space.lg, marginBottom: space.sm, padding: space.md, borderRadius: radius.md, borderWidth: stroke.thin, gap: space.xs },
  sheet: { position: 'absolute', left: space.md, right: space.md, bottom: space.md, maxHeight: '62%', borderRadius: radius.sheet, borderWidth: stroke.thin, padding: space.lg, gap: space.sm },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  fields: { flexGrow: 0, gap: space.md },
  chipBlock: { gap: space.sm, paddingTop: space.md },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48 },
  laneRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 56, paddingVertical: space.sm, borderBottomWidth: stroke.thin },
  sheetActions: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  sheetFooter: { gap: space.md },
  picker: { position: 'absolute', left: space.md, right: space.md, bottom: space.md, maxHeight: '55%', borderRadius: radius.sheet, borderWidth: stroke.thin, padding: space.lg, gap: space.sm },
  pickerList: { flexGrow: 0 },
  pickerRow: { minHeight: 48, justifyContent: 'center', borderBottomWidth: stroke.thin, paddingHorizontal: space.sm },
  emptyBar: { borderTopWidth: stroke.thin, padding: space.lg, gap: space.md },
});

export const flowEditorStyles = styles;
