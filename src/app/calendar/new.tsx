import { useLocalSearchParams } from 'expo-router';
import { NewEventScreen } from '../../features/calendar/NewEventScreen';
import { deviceZone, todayIn } from '../../features/calendar/time';

export default function NewEventRoute() {
  const params = useLocalSearchParams<{ day?: string; zone?: string }>();
  const zone = typeof params.zone === 'string' && params.zone ? params.zone : deviceZone();
  const day = typeof params.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(params.day) ? params.day : todayIn(zone);
  return <NewEventScreen day={day} zone={zone} />;
}
