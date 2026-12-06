import { Stack } from 'expo-router';
import { RailFrame } from '../../layout/RailFrame';
import { useStackOptions } from '../../layout/stackOptions';
import { TeamOnly } from '../../screens/Gate';

export default function AttendanceLayout() {
  const stackOptions = useStackOptions();
  return (
    <TeamOnly>
      <RailFrame tab="work">
        <Stack screenOptions={stackOptions} />
      </RailFrame>
    </TeamOnly>
  );
}
