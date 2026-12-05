import { useLocalSearchParams } from 'expo-router';
import { FilesScreen } from '../../features/files/FilesScreen';
import { spaces, type Space } from '../../features/files/api';

export default function FilesRoute() {
  const params = useLocalSearchParams<{ q?: string; space?: string }>();
  const space = spaces.find((one) => one === params.space) as Space | undefined;
  return <FilesScreen initialQuery={typeof params.q === 'string' ? params.q.slice(0, 64) : ''} initialSpace={space ?? 'mine'} />;
}
