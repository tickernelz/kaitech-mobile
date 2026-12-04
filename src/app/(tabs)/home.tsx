import { Redirect } from 'expo-router';
import { useCan } from '../../auth/useAccess';
import { ClientHome } from '../../features/client/ClientHome';
import { TeamHome } from '../../features/home/TeamHome';

export default function HomeTab() {
  const client = useCan('client.home');
  const team = useCan('team');
  if (client) return <ClientHome />;
  return team ? <TeamHome /> : <Redirect href="/" />;
}
