import { useLocalSearchParams } from 'expo-router';
import { idParam } from '../../../features/discovery/params';
import { DocumentsScreen } from '../../../features/reader/DocumentsScreen';

export default function DocumentsRoute() {
  const params = useLocalSearchParams<{ id: string }>();
  const programme = idParam(params.id);
  return programme ? <DocumentsScreen programme={programme} /> : null;
}
