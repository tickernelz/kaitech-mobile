import { useLocalSearchParams } from 'expo-router';
import { GuestScreen } from '../features/kaispace/GuestScreen';

export default function Guest() {
  const { link } = useLocalSearchParams<{ link?: string }>();
  return <GuestScreen key={String(link ?? '')} />;
}
