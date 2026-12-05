import { useLocalSearchParams } from 'expo-router';
import { textParam } from '../../features/discovery/params';
import { ConnectScreen } from '../../features/email/ConnectScreen';

export default function EmailConnectRoute() {
  const params = useLocalSearchParams<{ email?: string }>();
  return <ConnectScreen email={textParam(params.email)} />;
}
