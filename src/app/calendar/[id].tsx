import { useLocalSearchParams } from 'expo-router';
import { EventScreen } from '../../features/calendar/EventScreen';
import { deviceZone } from '../../features/calendar/time';
import { idParam } from '../../features/discovery/params';

export default function EventRoute() {
  const params = useLocalSearchParams<{ id: string; zone?: string }>();
  const id = idParam(params.id);
  if (!id) return null;
  return <EventScreen id={id} zone={typeof params.zone === 'string' && params.zone ? params.zone : deviceZone()} />;
}
