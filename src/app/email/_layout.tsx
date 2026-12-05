import { Stack } from 'expo-router';
import { useStackOptions } from '../../layout/stackOptions';
import { TeamOnly } from '../../screens/Gate';

export default function EmailLayout() {
  const stackOptions = useStackOptions();
  return (
    <TeamOnly>
      <Stack screenOptions={stackOptions} />
    </TeamOnly>
  );
}
