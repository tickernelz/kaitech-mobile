import { randomUUID } from 'expo-crypto';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { ApiError } from '../../api/odoo';
import { useSession } from '../../auth/session';
import { space } from '../../theme';
import { useErrorText } from '../../ui/Blocks';
import { Button } from '../../ui/Button';
import { PickField } from '../../ui/PickField';
import { Sheet, SheetItem } from '../../ui/Sheet';
import { Text } from '../../ui/Text';
import { TextField } from '../../ui/TextField';
import { askCorrection, reasonLimit, type Correction, type Direction, type Position, type Today } from './api';
import { clockAt, longDay } from './format';
import { useServerNow } from './clock';

export const reasonKeys = ['client', 'home', 'field', 'gps', 'other'] as const;
export type ReasonKey = (typeof reasonKeys)[number];

export function composeReason(label: string, note: string): string {
  const said = note.trim();
  return (said ? `${label}: ${said}` : label).slice(0, reasonLimit);
}

export function CorrectionSheet({
  direction,
  today,
  position,
  onClose,
  onSent,
}: {
  direction: Direction;
  today: Today;
  position: Position | null;
  onClose: () => void;
  onSent: (correction: Correction) => void;
}) {
  const { t, i18n } = useTranslation();
  const { active } = useSession();
  const errorText = useErrorText();
  const now = useServerNow(today.skewMs);
  const [reason, setReason] = useState<ReasonKey | null>(null);
  const [picking, setPicking] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const label = reason ? t(`attendance.reasons.${reason}`) : null;
  const composed = label ? composeReason(label, note) : '';
  const key = useMemo(() => (composed ? randomUUID() : ''), [composed]);

  const send = async () => {
    if (!active || busy) return;
    if (!label || (reason === 'other' && !note.trim())) {
      setMissing(true);
      return;
    }
    setBusy(true);
    setFailed(null);
    try {
      onSent(await askCorrection(active, key, direction, composed, position));
    } catch (error) {
      setFailed(error instanceof ApiError && error.code === 'direction_mismatch' ? t('attendance.directionChanged') : errorText(error));
      setBusy(false);
    }
  };

  return (
    <Sheet title={t('attendance.askCorrection')} onClose={onClose} gap={space.x14} testID="attendance-correction">
      <View style={styles.row}>
        <PickField label={t('attendance.date')} value={longDay(today.date, i18n.language)} style={styles.half} testID="attendance-correction-date" />
        <PickField label={t(direction === 'in' ? 'attendance.timeIn' : 'attendance.timeOut')} value={clockAt(now, today.tz, i18n.language)} style={styles.half} testID="attendance-correction-time" />
      </View>
      <PickField
        label={t('attendance.reason')}
        value={label}
        placeholder={t('attendance.pickReason')}
        error={missing && !label ? t('attendance.reasonMissing') : null}
        onPress={() => setPicking((open) => !open)}
        testID="attendance-correction-reason"
      />
      {picking ? (
        <View accessibilityRole="radiogroup" testID="attendance-correction-reasons">
          {reasonKeys.map((one) => (
            <SheetItem
              key={one}
              label={t(`attendance.reasons.${one}`)}
              selected={one === reason}
              onPress={() => {
                setReason(one);
                setPicking(false);
              }}
              testID={`attendance-reason-${one}`}
            />
          ))}
        </View>
      ) : null}
      <TextField
        label={t('attendance.note')}
        value={note}
        onChangeText={setNote}
        multiline
        maxLength={reasonLimit - 40}
        error={missing && reason === 'other' && !note.trim() ? t('attendance.noteMissing') : null}
        style={styles.note}
        testID="attendance-correction-note"
      />
      {failed ? (
        <Text variant="footnote" tone="dangerInk" accessibilityRole="alert" accessibilityLiveRegion="polite" testID="attendance-correction-error">
          {failed}
        </Text>
      ) : null}
      <Button label={t('attendance.sendToManager')} busy={busy} onPress={() => void send()} testID="attendance-correction-send" />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.x10 },
  half: { flex: 1 },
  note: { minHeight: 94, textAlignVertical: 'top' },
});
