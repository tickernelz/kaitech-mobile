import { useLocalSearchParams } from 'expo-router';
import { idParam } from '../../../features/discovery/params';
import { ThreadScreen } from '../../../features/email/ThreadScreen';

export default function EmailThreadRoute() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = idParam(params.id);
  return id ? <ThreadScreen key={id} id={id} /> : null;
}
