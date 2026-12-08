import { useLocalSearchParams } from 'expo-router';
import { idParam } from '../../features/discovery/params';
import { FlowApprovalScreen } from '../../features/flow/FlowApprovalScreen';
import { ClientOnly } from '../../screens/Gate';

export default function FlowApprovalRoute() {
  const params = useLocalSearchParams<{ flow: string }>();
  return (
    <ClientOnly>
      <FlowApprovalScreen id={idParam(params.flow)} />
    </ClientOnly>
  );
}
