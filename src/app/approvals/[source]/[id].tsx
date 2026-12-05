import { useLocalSearchParams } from 'expo-router';
import { DetailScreen } from '../../../features/approvals/DetailScreen';
import { idParam } from '../../../features/discovery/params';

export default function ApprovalRoute() {
  const params = useLocalSearchParams<{ source: string; id: string }>();
  const id = idParam(params.id);
  const source = typeof params.source === 'string' && /^[a-z_]+$/.test(params.source) ? params.source : null;
  if (!id || !source) return null;
  return <DetailScreen source={source} id={id} />;
}
