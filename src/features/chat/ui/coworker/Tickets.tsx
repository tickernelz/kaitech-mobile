import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { radius, space, stroke, useTheme } from '../../../../theme';
import { Button } from '../../../../ui/Button';
import { Icon, type IconName } from '../../../../ui/icons';
import { Pressable } from '../../../../ui/Pressable';
import { Sheet } from '../../../../ui/Sheet';
import { Text } from '../../../../ui/Text';
import { useChat } from '../../chat';
import type { TicketAsk } from '../../coworker';
import { useLiveTicket } from '../../liveTicket';
import { answerQuestion, lastSteps, type Option, type Question, type Ticket, type TicketState } from '../../tickets';
import { failureText } from '../actions/failure';

const glyphs: Record<TicketState, IconName> = { draft: 'clock', progress: 'play', blocked: 'pause', done: 'check', cancelled: 'stop' };

function useStateColors(state: TicketState) {
  const { colors } = useTheme();
  if (state === 'blocked') return { ink: colors.warnInk, band: colors.warnBand };
  if (state === 'done') return { ink: colors.okInk, band: colors.okBand };
  if (state === 'progress') return { ink: colors.infoInk, band: colors.infoBand };
  return { ink: colors.inkSoft, band: colors.surface2 };
}

export function ticketHref(id: number) {
  return { pathname: '/ticket/[id]' as const, params: { id: String(id) } };
}

export function StateChip({ state }: { state: TicketState }) {
  const { t } = useTranslation('chat');
  const { ink, band } = useStateColors(state);
  return (
    <View style={[styles.chip, { backgroundColor: band, borderColor: ink }]} testID={`ticket-state-${state}`}>
      <Icon name={glyphs[state]} size={14} color={ink} />
      <Text variant="label" style={{ color: ink }}>
        {t(`tickets.state.${state}`)}
      </Text>
    </View>
  );
}

export function TicketCard({ ticket: initial }: { ticket: Ticket }) {
  const { t } = useTranslation('chat');
  const { colors } = useTheme();
  const router = useRouter();
  const { ticket, gone } = useLiveTicket(initial);
  const steps = lastSteps(ticket, 1);
  if (gone) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[ticket.number, ticket.name, t(`tickets.state.${ticket.state}`), ...steps.map((step) => `${step.actor}: ${step.body}`)].join(', ')}
      onPress={() => router.push(ticketHref(ticket.id))}
      style={[styles.card, { borderColor: colors.line, backgroundColor: colors.surface }]}
      testID={`ticket-card-${ticket.id}`}>
      <View style={styles.head}>
        <Icon name="ticket" size={16} color={colors.inkSoft} />
        <Text variant="label" tone="inkSoft">
          {ticket.number}
        </Text>
        <StateChip state={ticket.state} />
      </View>
      <Text variant="callout" style={styles.bold} numberOfLines={2}>
        {ticket.name}
      </Text>
      <Text variant="footnote" tone="inkSoft" numberOfLines={1}>
        {t('tickets.askedBy', { requester: ticket.requester, agent: ticket.agent })}
      </Text>
      {steps.map((step) => (
        <Text key={step.id} variant="footnote" numberOfLines={2}>
          {`${step.actor}: ${step.body}`}
        </Text>
      ))}
      {ticket.state === 'progress' && ticket.live ? (
        <Text variant="footnote" tone="infoInk" accessibilityLiveRegion="polite">
          {t('tickets.working')}
        </Text>
      ) : null}
    </Pressable>
  );
}

export function TicketAskCard({ ask }: { ask: TicketAsk }) {
  const { t } = useTranslation('chat');
  const { colors } = useTheme();
  const online = useChat((state) => state.online);
  const [answered, setAnswered] = useState<Question | null>(null);
  const { ticket, gone, setTicket } = useLiveTicket(ask.ticket);
  const [sheet, setSheet] = useState(false);
  const fresh = ticket.questions.find((item) => item.id === ask.question.id);
  const question: Question = answered ?? (fresh ? { ...fresh, canAnswer: ticket.canDecide && fresh.state === 'open' } : ask.question);
  const deciders = ticket.answerers.join(', ') || ticket.requester;
  const chosen = question.options.find((option) => option.id === question.answeredOption);
  const open = question.state === 'open';
  if (gone) return null;
  const heading = open ? t('tickets.waitsFor', { number: ticket.number, people: deciders }) : ticket.number;
  const status = !open
    ? chosen
      ? t('tickets.chose', { person: question.answeredBy, option: chosen.label })
      : question.answeredBy
        ? t('tickets.answeredInWords', { person: question.answeredBy })
        : t('tickets.noLongerWaiting')
    : question.canAnswer
      ? null
      : t('tickets.only', { people: deciders });
  return (
    <View style={[styles.card, { borderColor: open ? colors.warnInk : colors.line, backgroundColor: open ? colors.warnBand : colors.surface }]} testID={`ticket-ask-${question.id}`}>
      <View accessible accessibilityLabel={[heading, status].filter(Boolean).join('. ')} accessibilityLiveRegion="polite" style={styles.askText}>
        <View style={styles.head}>
          <Icon name={open ? 'pause' : 'check'} size={16} color={open ? colors.warnInk : colors.okInk} />
          <Text variant="footnote" tone={open ? 'warnInk' : 'inkSoft'} style={[styles.bold, styles.flex]}>
            {heading}
          </Text>
        </View>
        {status ? (
          <Text variant="footnote" tone={open ? 'ink' : 'inkSoft'} testID={open ? undefined : `ticket-ask-done-${question.id}`}>
            {status}
          </Text>
        ) : null}
      </View>
      {open && question.canAnswer ? <Button label={t('tickets.answer')} onPress={() => setSheet(true)} testID={`ticket-answer-${question.id}`} /> : null}
      {sheet ? (
        <AnswerSheet
          question={question}
          online={online}
          onClose={() => setSheet(false)}
          onAnswered={(next, option) => {
            if (next) setTicket(next);
            setAnswered({ ...question, state: 'answered', answeredOption: option.id, answeredBy: t('tickets.you'), canAnswer: false });
            setSheet(false);
          }}
        />
      ) : null}
    </View>
  );
}

export function AnswerSheet({ question, online, onClose, onAnswered }: { question: Question; online: boolean; onClose: () => void; onAnswered: (next: Ticket | null, option: Option) => void }) {
  const { t } = useTranslation('chat');
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const choose = async (option: Option) => {
    setBusy(option.id);
    setError(null);
    const result = await answerQuestion(question.id, option.id);
    setBusy(null);
    if (result.ok) onAnswered(result.value, option);
    else setError(failureText(t, result));
  };
  return (
    <Sheet title={question.question} detail={`${t('tickets.recommended')}: ${question.recommendation}`} onClose={onClose} testID="ticket-answer-sheet">
      <View style={styles.options}>
        {question.options.map((option) => (
          <Button
            key={option.id}
            label={option.recommended ? `${option.label} · ${t('tickets.recommended')}` : option.label}
            kind={option.recommended ? 'primary' : 'secondary'}
            busy={busy === option.id}
            disabled={!online || busy !== null}
            onPress={() => void choose(option)}
            testID={`ticket-option-${option.id}`}
          />
        ))}
        {!online ? (
          <Text variant="footnote" tone="inkSoft" testID="ticket-offline">
            {t('tickets.offline')}
          </Text>
        ) : null}
        {error ? (
          <Text variant="footnote" tone="danger">
            {error}
          </Text>
        ) : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '600' },
  card: { borderWidth: stroke.thin, borderRadius: radius.card, padding: space.md, gap: space.sm },
  askText: { gap: space.xs },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  chip: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.sm, paddingVertical: space.xs, borderRadius: radius.pill, borderWidth: stroke.thin },
  options: { gap: space.sm, padding: space.lg },
});
