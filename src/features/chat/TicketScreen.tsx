import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { readableWidth } from '../../layout/windowClass';
import { radius, space, stroke, type as typography, useTheme } from '../../theme';
import { Button } from '../../ui/Button';
import { StateView } from '../../ui/Blocks';
import { openDialog } from '../../ui/dialog';
import { haptic } from '../../ui/haptic';
import { Icon } from '../../ui/icons';
import { IconButton } from '../../ui/IconButton';
import { useBottomInset } from '../../ui/insets';
import { PushHeader } from '../../ui/PushHeader';
import { Text } from '../../ui/Text';
import { send, useChat } from './chat';
import { useLiveTicket } from './liveTicket';
import { followTicket, readTicket, stopTicket, type Question, type Ticket } from './tickets';
import { failureText } from './ui/actions/failure';
import { AnswerSheet, StateChip, ticketHref } from './ui/coworker/Tickets';
import { useChatFormat } from './ui/format';
import { utc } from './odoo';

type Loaded = { ticket: Ticket } | { gone: true } | { failed: true } | null;

export function TicketScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  return <TicketDetail id={Number(params.id)} />;
}

export function TicketDetail({ id, inline = false }: { id: number; inline?: boolean }) {
  const accountId = useChat((state) => state.accountId);
  const [loaded, setLoaded] = useState<Loaded>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!Number.isInteger(id) || id <= 0) return;
    let live = true;
    void readTicket(accountId, id).then((reading) => {
      if (live) setLoaded(reading ?? { failed: true });
    });
    return () => {
      live = false;
    };
  }, [accountId, id, attempt]);
  const { t } = useTranslation('chat');
  const { colors } = useTheme();
  const inset = useBottomInset(space.lg);
  const shell = (children: React.ReactNode) => (
    <SafeAreaView edges={['left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas, paddingBottom: inset }]} testID="ticket-screen">
      <PushHeader title={t('tickets.one')} back={!inline} fallback="/tasks" />
      {children}
    </SafeAreaView>
  );
  if (!loaded) return shell(<StateView loading testID="ticket-screen" />);
  if ('gone' in loaded) return shell(<StateView empty={{ title: t('tickets.goneTitle'), body: t('tickets.goneBody'), icon: 'lock' }} testID="ticket-gone" />);
  if ('failed' in loaded) return shell(<StateView error={new Error(t('tickets.loadFailed'))} onRetry={() => setAttempt((value) => value + 1)} testID="ticket-failed" />);
  return <TicketView initial={loaded.ticket} inline={inline} />;
}

function TicketView({ initial, inline }: { initial: Ticket; inline: boolean }) {
  const { t } = useTranslation('chat');
  const { colors } = useTheme();
  const router = useRouter();
  const { clock, dayLabel } = useChatFormat();
  const online = useChat((state) => state.online);
  const { ticket, gone, setTicket } = useLiveTicket(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answering, setAnswering] = useState<Question | null>(null);
  const [note, setNote] = useState('');
  const [sent, setSent] = useState(false);
  const field = useRef<ComponentRef<typeof TextInput>>(null);
  const inset = useBottomInset(space.md);

  if (gone) {
    return (
      <SafeAreaView edges={['left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="ticket-screen">
        <PushHeader title={t('tickets.one')} back={!inline} fallback="/tasks" />
        <StateView empty={{ title: t('tickets.goneTitle'), body: t('tickets.goneBody'), icon: 'lock' }} testID="ticket-gone" />
      </SafeAreaView>
    );
  }

  const act = async (work: () => ReturnType<typeof stopTicket>) => {
    setBusy(true);
    setError(null);
    const result = await work();
    setBusy(false);
    if (result.ok && result.value) setTicket(result.value);
    else if (!result.ok) {
      haptic.error();
      setError(failureText(t, result));
    }
  };

  const askStop = async () => {
    const answer = await openDialog({
      title: t('tickets.stopTitle', { number: ticket.number }),
      body: t('tickets.stopConfirm'),
      danger: true,
      choices: [
        { key: 'keep', label: t('tickets.keep'), tone: 'cancel' },
        { key: 'stop', label: t('tickets.stop'), tone: 'danger' },
      ],
      testID: 'ticket-stop-dialog',
    });
    if (answer?.key === 'stop') await act(() => stopTicket(ticket.id));
  };

  const openChat = () => router.navigate({ pathname: '/', params: { channel: String(ticket.channelId), ...(ticket.cardMessageId ? { message: String(ticket.cardMessageId) } : {}) } });

  const correct = async () => {
    const text = note.trim();
    if (!text || !ticket.cardMessageId) return;
    const key = await send({ channelId: ticket.channelId, text, parentId: ticket.cardMessageId, mentions: [], files: [] });
    if (!key) {
      setError(t('tickets.correctionFailed'));
      return;
    }
    haptic.send();
    setNote('');
    setSent(true);
    field.current?.blur();
  };

  const opened = utc(ticket.openedAt);
  const open = ticket.questions.filter((question) => question.state === 'open');
  const canWrite = ticket.member && ticket.cardMessageId > 0;
  const waitingFor = ticket.state === 'blocked' ? ticket.answerers.join(', ') || ticket.requester : '';
  const facts: [string, string][] = [
    [t('tickets.facts.requester'), ticket.requester],
    [t('tickets.facts.agent'), ticket.agent],
    [t('tickets.facts.thread'), ticket.thread],
    [t('tickets.facts.programme'), ticket.programme],
    [t('tickets.facts.opened'), opened ? `${dayLabel(opened)} ${clock(opened)}` : ''],
    [t('tickets.facts.waitingFor'), waitingFor],
  ];
  const shownFacts = facts.filter(([, value]) => value);

  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID={`ticket-screen-${ticket.id}`}>
      <KeyboardAvoidingView style={styles.fill} behavior="padding" automaticOffset>
        <PushHeader
          title={ticket.number}
          back={!inline}
          fallback="/tasks"
          actions={ticket.channelId ? <IconButton icon="chat" label={t('tickets.openInChat')} onPress={openChat} testID="ticket-open-chat" /> : null}
        />
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.title}>
            <Text variant="headline" accessibilityRole="header">
              {ticket.name}
            </Text>
            <View style={styles.chips}>
              <StateChip state={ticket.state} />
              {ticket.state === 'progress' && ticket.live ? (
                <Text variant="footnote" tone="infoInk" accessibilityLiveRegion="polite" testID="ticket-working">
                  {t('tickets.working')}
                </Text>
              ) : null}
            </View>
          </View>
          {ticket.summary ? <Text variant="body">{ticket.summary}</Text> : null}
          <View style={[styles.group, { backgroundColor: colors.surface, borderColor: colors.line }]} testID="ticket-facts">
            {shownFacts.map(([label, value], index) => (
              <View key={label} style={[styles.fact, index > 0 && { borderTopColor: colors.line, borderTopWidth: stroke.hairline }]}>
                <Text variant="footnote" tone="inkSoft">
                  {label}
                </Text>
                <Text variant="body">{value}</Text>
              </View>
            ))}
          </View>
          {open.map((question) => (
            <View key={question.id} style={[styles.ask, { backgroundColor: colors.warnBand, borderColor: colors.line }]} testID={`ticket-question-${question.id}`}>
              <View style={styles.row}>
                <Icon name="question" size={20} color={colors.warnInk} />
                <Text variant="row" style={styles.fill}>
                  {question.question}
                </Text>
              </View>
              {question.recommendation ? (
                <Text variant="footnote" tone="ink">
                  {`${t('tickets.recommended')}: ${question.recommendation}`}
                </Text>
              ) : null}
              {ticket.canDecide ? (
                <Button label={t('tickets.answer')} onPress={() => setAnswering(question)} testID={`ticket-answer-${question.id}`} />
              ) : (
                <Text variant="footnote" tone="inkSoft">
                  {t('tickets.only', { people: ticket.answerers.join(', ') || ticket.requester })}
                </Text>
              )}
            </View>
          ))}
          {ticket.result ? (
            <View style={styles.block}>
              <Text variant="row" accessibilityRole="header">
                {t('tickets.result')}
              </Text>
              <Text variant="body">{ticket.result}</Text>
            </View>
          ) : null}
          {ticket.checkpoints.length ? (
            <View style={styles.block} testID="ticket-timeline">
              <Text variant="row" accessibilityRole="header">
                {t('tickets.timeline')}
              </Text>
              <View style={[styles.group, { backgroundColor: colors.surface, borderColor: colors.line }]}>
                {ticket.checkpoints.map((step, index) => {
                  const at = utc(step.at);
                  return (
                    <View key={step.id} style={[styles.step, index > 0 && { borderTopColor: colors.line, borderTopWidth: stroke.hairline }]} testID={`ticket-step-${step.id}`}>
                      <Text variant="footnote" tone="inkSoft" style={styles.time}>
                        {at ? clock(at) : ''}
                      </Text>
                      <View style={styles.fill}>
                        <Text variant="footnote" tone="inkSoft">
                          {step.actor}
                        </Text>
                        <Text variant="body">{step.body}</Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          ) : null}
          {ticket.linked.length ? (
            <View style={styles.block} testID="ticket-linked">
              <Text variant="row" accessibilityRole="header">
                {t('tickets.related')}
              </Text>
              <View style={styles.linked}>
                {ticket.linked.map((item) => (
                  <Button
                    key={item.id}
                    kind="outline"
                    icon="ticket"
                    label={item.name ? `${item.number} ${item.name}` : item.number}
                    disabled={!item.name}
                    onPress={() => router.push(ticketHref(item.id))}
                    testID={`ticket-linked-${item.id}`}
                  />
                ))}
              </View>
            </View>
          ) : null}
          {error ? (
            <Text variant="footnote" tone="dangerInk" accessibilityLiveRegion="polite" testID="ticket-error">
              {error}
            </Text>
          ) : null}
          {!online && (ticket.canStop || ticket.canFollow || ticket.canDecide) ? (
            <Text variant="footnote" tone="inkSoft" testID="ticket-offline">
              {t('tickets.offline')}
            </Text>
          ) : null}
        </ScrollView>
        <View style={[styles.bar, { backgroundColor: colors.surface, borderTopColor: colors.line, paddingBottom: inset }]} testID="ticket-actions">
          {canWrite ? (
            <View style={styles.row}>
              <TextInput
                ref={field}
                value={note}
                onChangeText={(next) => {
                  setNote(next);
                  if (sent) setSent(false);
                }}
                placeholder={sent ? t('tickets.correctionSent') : t('tickets.correction')}
                placeholderTextColor={colors.inkFaint}
                accessibilityLabel={t('tickets.correction')}
                multiline
                maxLength={2000}
                style={[typography.body, styles.input, { backgroundColor: colors.surface2, color: colors.ink }]}
                testID="ticket-correction"
              />
              {note.trim() ? <IconButton icon="send" label={t('tickets.sendCorrection')} filled onPress={() => void correct()} testID="ticket-correction-send" /> : null}
            </View>
          ) : null}
          <View style={styles.row}>
            {ticket.canFollow ? (
              <Button
                label={ticket.following ? t('tickets.unfollow') : t('tickets.follow')}
                kind="secondary"
                disabled={!online || busy}
                onPress={() => void act(() => followTicket(ticket.id, !ticket.following))}
                style={styles.fill}
                testID="ticket-follow"
              />
            ) : null}
            {ticket.canStop ? (
              <Button label={t('tickets.stop')} kind="danger" icon="stop" busy={busy} disabled={!online} onPress={() => void askStop()} style={styles.fill} testID="ticket-stop" />
            ) : !ticket.canFollow && ticket.channelId ? (
              <Button label={t('tickets.openInChat')} kind="secondary" icon="chat" onPress={openChat} style={styles.fill} testID="ticket-chat" />
            ) : null}
          </View>
        </View>
      </KeyboardAvoidingView>
      {answering ? (
        <AnswerSheet
          question={answering}
          online={online}
          onClose={() => setAnswering(null)}
          onAnswered={(next) => {
            if (next) setTicket(next);
            setAnswering(null);
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: space.lg, gap: space.lg, width: '100%', maxWidth: readableWidth, alignSelf: 'center' },
  title: { gap: space.sm },
  chips: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.sm },
  group: { borderRadius: radius.card, borderWidth: stroke.thin, overflow: 'hidden' },
  fact: { paddingHorizontal: space.md, paddingVertical: space.sm, gap: 2, minHeight: 48, justifyContent: 'center' },
  ask: { borderRadius: radius.card, borderWidth: stroke.thin, padding: space.md, gap: space.sm },
  block: { gap: space.sm },
  linked: { gap: space.sm },
  step: { flexDirection: 'row', gap: space.md, padding: space.md },
  time: { minWidth: 44 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  bar: { borderTopWidth: stroke.thin, paddingHorizontal: space.lg, paddingTop: space.md, gap: space.sm },
  input: { flex: 1, minHeight: 48, maxHeight: 120, borderRadius: radius.field, paddingHorizontal: space.md, paddingVertical: space.sm },
});
