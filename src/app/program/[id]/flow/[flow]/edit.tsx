import { useLocalSearchParams } from 'expo-router';
import { idParam } from '../../../../../features/discovery/params';
import { FlowEditorScreen } from '../../../../../features/flow/FlowEditorScreen';

export default function FlowEditRoute() {
  const params = useLocalSearchParams<{ flow: string }>();
  const id = idParam(params.flow);
  if (!id) return null;
  return <FlowEditorScreen id={id} />;
}
