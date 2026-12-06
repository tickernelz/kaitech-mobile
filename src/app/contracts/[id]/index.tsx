import { useLocalSearchParams } from 'expo-router';
import { DetailScreen } from '../../../features/contracts/DetailScreen';
import { idParam } from '../../../features/discovery/params';

export default function ContractRoute() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = idParam(params.id);
  return id ? <DetailScreen key={id} id={id} /> : null;
}
