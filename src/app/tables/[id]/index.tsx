import { useLocalSearchParams } from 'expo-router';
import { idParam } from '../../../features/discovery/params';
import { TableScreen } from '../../../features/tables/TableScreen';

export default function TableRoute() {
  const params = useLocalSearchParams<{ id: string; row?: string }>();
  const id = idParam(params.id);
  if (!id) return null;
  return <TableScreen id={id} focusRow={params.row ? idParam(params.row) : null} />;
}
