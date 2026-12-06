import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space, useTheme } from '../../../theme';
import { Icon } from '../../../ui/icons';
import { Sheet, SheetItem, SheetSection } from '../../../ui/Sheet';
import { Text } from '../../../ui/Text';
import { Dot } from './Avatar';
import { zoneAt, type Player, type Zone } from './model';

function Person({ player, zone, self }: { player: Player; zone: Zone | null; self: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const states = [player.hand ? t('kaispace.room.handState') : null, player.micMuted ? t('kaispace.room.micOffState') : null, player.cameraOff ? t('kaispace.room.cameraOffState') : null].filter(Boolean);
  const name = self ? t('kaispace.room.you', { name: player.name }) : player.name;
  const where = zone?.name || t('kaispace.room.noZone');
  return (
    <View style={styles.person} accessible accessibilityLabel={[name, where, ...states].join(', ')} testID={`kaispace-person-${player.id}`}>
      <Dot name={player.name} color={player.color} self={self} />
      <View style={styles.lines}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {name}
        </Text>
        <Text variant="footnote" tone="inkSoft" numberOfLines={1}>
          {where}
        </Text>
      </View>
      {player.hand ? <Icon name="raiseHand" size={20} color={colors.warnInk} /> : null}
      <Icon name={player.micMuted ? 'micOff' : 'mic'} size={20} color={player.micMuted ? colors.inkFaint : colors.ink} />
      <Icon name={player.cameraOff ? 'videoOff' : 'video'} size={20} color={player.cameraOff ? colors.inkFaint : colors.ink} />
    </View>
  );
}

export function PeopleSheet({
  players,
  zones,
  listed,
  selfId,
  here,
  onZone,
  onClose,
}: {
  players: Player[];
  zones: Zone[];
  listed: Zone[];
  selfId: string | null;
  here: string | null;
  onZone: (zone: Zone) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const sorted = [...players].sort((a, b) => Number(b.id === selfId) - Number(a.id === selfId) || Number(b.hand) - Number(a.hand) || a.name.localeCompare(b.name));
  return (
    <Sheet title={t('kaispace.room.peopleTitle')} onClose={onClose} testID="kaispace-people">
      <SheetSection title={t('kaispace.room.people', { count: players.length })} />
      {sorted.map((player) => (
        <Person key={player.id} player={player} zone={zoneAt(zones, player.x, player.y)} self={player.id === selfId} />
      ))}
      {listed.length > 0 ? <SheetSection title={t('kaispace.room.zonesTitle')} /> : null}
      {listed.map((zone) => (
        <SheetItem
          key={zone.id}
          icon={zone.kind === 'record' ? 'zoneRecord' : zone.kind === 'meeting' ? 'zoneMeeting' : 'teleport'}
          label={zone.name || t('kaispace.room.unnamedZone')}
          detail={t('kaispace.room.zonePeople', { count: players.filter((player) => zoneAt([zone], player.x, player.y)).length })}
          selected={zone.id === here}
          onPress={zone.id === here ? undefined : () => onZone(zone)}
          testID={`kaispace-zone-${zone.id}`}
        />
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  person: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingHorizontal: space.sm },
  lines: { flex: 1, gap: 2 },
});
