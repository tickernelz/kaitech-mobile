import { useLocalSearchParams } from 'expo-router';
import { idParam } from '../../../features/discovery/params';
import { CompareScreen } from '../../../features/mom/CompareScreen';
import { DialogLayer } from '../../../ui/Dialog';

export default function CompareRoute() {
  const params = useLocalSearchParams<{ meeting: string; programme?: string }>();
  const meeting = idParam(params.meeting);
  const programme = idParam(params.programme);
  if (!meeting || !programme) return null;
  return (
    <>
      <CompareScreen programme={programme} meeting={meeting} />
      <DialogLayer />
    </>
  );
}
