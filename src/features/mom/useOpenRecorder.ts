import { useRouter } from 'expo-router';
import { useSession } from '../../auth/session';
import { useRecording } from './recorder';

export function useOpenRecorder(): () => void {
  const router = useRouter();
  const { active } = useSession();
  const recording = useRecording();
  return () => router.push(recording && recording.account === active?.id ? '/mom/record' : '/mom/new');
}
