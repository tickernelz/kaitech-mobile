import { useLocalSearchParams } from 'expo-router';
import { SignScreen } from '../../../features/contracts/SignScreen';
import { idParam } from '../../../features/discovery/params';

export default function ContractSignRoute() {
  const params = useLocalSearchParams<{ id: string; consent?: string }>();
  const id = idParam(params.id);
  return id ? <SignScreen key={id} id={id} consented={params.consent === '1'} /> : null;
}
