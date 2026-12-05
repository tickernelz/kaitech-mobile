import { useLocalSearchParams } from 'expo-router';
import { idParam } from '../../../features/discovery/params';
import { AccountScreen } from '../../../features/email/AccountScreen';

export default function EmailAccountRoute() {
  const params = useLocalSearchParams<{ id: string }>();
  return <AccountScreen id={idParam(params.id)} />;
}
