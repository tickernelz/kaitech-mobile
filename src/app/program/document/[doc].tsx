import { useLocalSearchParams } from 'expo-router';
import { idParam } from '../../../features/discovery/params';
import { DocumentScreen } from '../../../features/reader/DocumentScreen';

export default function DocumentRoute() {
  const params = useLocalSearchParams<{ doc: string }>();
  const id = idParam(params.doc);
  return id ? <DocumentScreen id={id} /> : null;
}
