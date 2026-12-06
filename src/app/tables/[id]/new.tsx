import { useLocalSearchParams } from 'expo-router';
import { idParam } from '../../../features/discovery/params';
import { NewRowScreen } from '../../../features/tables/NewRowScreen';

export default function NewRowRoute() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = idParam(params.id);
  return id ? <NewRowScreen id={id} /> : null;
}
