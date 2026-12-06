import { useLocalSearchParams } from 'expo-router';
import { FilesScreen } from '../../features/files/FilesScreen';
import { spaces, type Space } from '../../features/files/api';
import { idParam } from '../../features/discovery/params';

export default function FilesRoute() {
  const params = useLocalSearchParams<{ q?: string; space?: string; project?: string; projectName?: string }>();
  const project = idParam(params.project);
  const space = spaces.find((one) => one === params.space) as Space | undefined;
  return <FilesScreen initialQuery={typeof params.q === 'string' ? params.q.slice(0, 64) : ''} initialSpace={space ?? 'mine'} initialFolder={project ? { id: project, name: typeof params.projectName === 'string' ? params.projectName : '', fileCount: 0 } : null} />;
}
