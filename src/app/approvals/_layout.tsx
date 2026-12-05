import { Stack } from 'expo-router';
import { useStackOptions } from '../../layout/stackOptions';
import { TeamOnly } from '../../screens/Gate';

export default function ApprovalsLayout() {
  const stackOptions = useStackOptions();
  return (
    <TeamOnly>
      <Stack screenOptions={stackOptions} />
    </TeamOnly>
  );
}
