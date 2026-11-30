import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChatInfoScreen } from '../../features/chat/ui/info/ChatInfoScreen';
import { useWindowClass } from '../../layout/windowClass';

export default function ChatInfoRoute() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string }>();
  const id = Number(params.id);
  const { windowClass } = useWindowClass();
  if (!Number.isInteger(id) || id <= 0) return null;
  return <ChatInfoScreen channelId={id} twoPane={windowClass === 'expanded'} onClose={() => (router.canGoBack() ? router.back() : router.replace('/'))} />;
}
