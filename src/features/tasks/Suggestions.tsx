import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSession } from '../../auth/session';
import { radius, space, stroke, useTheme } from '../../theme';
import { Chip, useErrorText } from '../../ui/Blocks';
import { Button } from '../../ui/Button';
import { confirm } from '../../ui/dialog';
import { haptic } from '../../ui/haptic';
import { Icon } from '../../ui/icons';
import { Text } from '../../ui/Text';
import { showNotice } from '../../ui/undo';
import { utc } from '../chat/odoo';
import { useChatFormat } from '../chat/ui/format';
import { acceptSuggestion, dropSuggestion, type Suggestion } from './suggestions';

const urgencies = ['critical', 'high', 'medium', 'low'] as const;
type Urgency = (typeof urgencies)[number];

function isUrgency(value: string): value is Urgency {
  return (urgencies as readonly string[]).includes(value);
}

export function Suggestions({ items, onChanged }: { items: Suggestion[]; onChanged: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (!items.length) return null;
  return (
    <View testID="tasks-suggestions">
      <View style={styles.section} accessibilityRole="header">
        <Text variant="headline">{t('tasks.suggestion.title')}</Text>
        <Text variant="button" tone="inkSoft">
          {String(items.length)}
        </Text>
      </View>
      <View style={[styles.group, { backgroundColor: colors.surface, borderColor: colors.line }]}>
        {items.map((item, index) => (
          <SuggestionRow key={item.id} item={item} first={index === 0} onChanged={onChanged} />
        ))}
      </View>
    </View>
  );
}

function SuggestionRow({ item, first, onChanged }: { item: Suggestion; first: boolean; onChanged: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { active } = useSession();
  const errorText = useErrorText();
  const { listTime } = useChatFormat();
  const [busy, setBusy] = useState<'accept' | 'drop' | null>(null);
  const when = item.proposedAt ? listTime(utc(item.proposedAt)) : '';
  const from = [item.meeting ? t('tasks.suggestion.from', { meeting: item.meeting }) : '', when].filter(Boolean).join(' · ');

  const run = async (what: 'accept' | 'drop', step: () => Promise<unknown>, done: string) => {
    setBusy(what);
    try {
      await step();
      haptic.send();
      showNotice(done);
      onChanged();
    } catch (error) {
      haptic.error();
      showNotice(errorText(error));
    } finally {
      setBusy(null);
    }
  };

  const accept = () => {
    if (!active || busy) return;
    if (!item.ready) {
      router.push({ pathname: '/mom/assist/[part]', params: { part: 'tasks', meeting: String(item.meetingId) } });
      return;
    }
    void run('accept', () => acceptSuggestion(active, item.id), t('tasks.suggestion.accepted', { name: item.name }));
  };

  const drop = async () => {
    if (!active || busy) return;
    const go = await confirm({ title: t('tasks.suggestion.dropTitle'), body: item.name, cancel: t('mom.recorder.cancel'), confirm: t('tasks.suggestion.drop'), danger: true, icon: 'trash', testID: 'suggestion-drop-dialog' });
    if (go) await run('drop', () => dropSuggestion(active, item.id), t('tasks.suggestion.dropped', { name: item.name }));
  };

  return (
    <View style={styles.item} testID={`suggestion-${item.id}`}>
      {first ? null : <View style={[styles.divider, { backgroundColor: colors.line }]} />}
      <View style={styles.top}>
        <View style={[styles.tile, { backgroundColor: colors.warnBand }]}>
          <Icon name="task" size={22} color={colors.warnInk} />
        </View>
        <View style={styles.text}>
          <Text variant="row" numberOfLines={2}>
            {item.name}
          </Text>
          {from ? (
            <Text variant="footnote" tone="inkSoft" numberOfLines={1}>
              {from}
            </Text>
          ) : null}
          <View style={styles.chips}>
            <Chip label={t('tasks.suggestion.state')} tone="warn" />
            {isUrgency(item.urgency) ? <Chip label={t(`tasks.urgency.${item.urgency}`)} tone={item.urgency === 'critical' ? 'danger' : 'neutral'} /> : null}
          </View>
        </View>
      </View>
      <View style={styles.actions}>
        <Button kind="outline" height={44} label={t('tasks.suggestion.drop')} busy={busy === 'drop'} disabled={!!busy} onPress={() => void drop()} style={styles.flex} testID={`suggestion-drop-${item.id}`} />
        <Button
          height={44}
          label={t('tasks.suggestion.accept')}
          accessibilityHint={item.ready ? undefined : t('tasks.suggestion.needsOwner')}
          busy={busy === 'accept'}
          disabled={!!busy}
          onPress={accept}
          style={styles.flex}
          testID={`suggestion-accept-${item.id}`}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: space.x10, paddingHorizontal: 2 },
  group: { borderWidth: stroke.thin, borderRadius: radius.card, overflow: 'hidden' },
  item: { padding: space.md, gap: space.x10 },
  divider: { position: 'absolute', top: 0, left: 0, right: 0, height: stroke.thin },
  top: { flexDirection: 'row', gap: space.md },
  tile: { width: 40, height: 40, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: space.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.x6 },
  actions: { flexDirection: 'row', gap: space.sm },
  flex: { flex: 1 },
});
