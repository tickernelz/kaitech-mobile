import { useLocalSearchParams } from 'expo-router';
import { idParam } from '../../../../../features/discovery/params';
import { FlowScreen } from '../../../../../features/flow/FlowScreen';

export default function FlowRoute() {
  const params = useLocalSearchParams<{ flow: string }>();
  const id = idParam(params.flow);
  if (!id) return null;
  return <FlowScreen id={id} />;
}
