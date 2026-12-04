import { useLocalSearchParams } from 'expo-router';
import { FlowListScreen } from '../../../../features/flow/FlowListScreen';
import { idParam } from '../../../../features/discovery/params';

export default function FlowListRoute() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = idParam(params.id);
  return <FlowListScreen programme={id ?? null} />;
}
