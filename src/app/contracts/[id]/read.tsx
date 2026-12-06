import { useLocalSearchParams } from 'expo-router';
import { ReadScreen } from '../../../features/contracts/ReadScreen';
import { idParam } from '../../../features/discovery/params';

export default function ContractReadRoute() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = idParam(params.id);
  return id ? <ReadScreen key={id} id={id} /> : null;
}
