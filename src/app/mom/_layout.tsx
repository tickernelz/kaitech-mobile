import { Stack } from 'expo-router';
import { RailFrame } from '../../layout/RailFrame';
import { useStackOptions } from '../../layout/stackOptions';
import { TeamOnly } from '../../screens/Gate';

export default function MomLayout() {
  const stackOptions = useStackOptions();
  return (
    <TeamOnly>
      <RailFrame tab="work">
    <Stack screenOptions={stackOptions}>
      <Stack.Screen name="[meeting]" />
      <Stack.Screen name="new" />
      <Stack.Screen name="record" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
      <Stack.Screen name="sign" options={{ presentation: 'modal' }} />
      <Stack.Screen name="remove" options={{ presentation: 'modal' }} />
      <Stack.Screen name="list/[kind]" />
      <Stack.Screen name="followups" />
      <Stack.Screen name="client-org" />
      <Stack.Screen name="history/[recording]" />
      <Stack.Screen name="departments" />
      <Stack.Screen name="admin/[part]" />
      <Stack.Screen name="minutes/[part]" />
      <Stack.Screen name="assist/[part]" />
      <Stack.Screen name="transcript/[recording]" />
      <Stack.Screen name="transcript/speakers" />
      <Stack.Screen name="transcript/doubts" />
      <Stack.Screen name="final/[tool]" options={{ presentation: 'modal' }} />
      <Stack.Screen name="compare/[meeting]" />
      <Stack.Screen name="followup/[id]" />
      <Stack.Screen name="followup/edit" options={{ presentation: 'modal' }} />
      <Stack.Screen name="followup/new" options={{ presentation: 'modal' }} />
    </Stack>
      </RailFrame>
    </TeamOnly>
  );
}
