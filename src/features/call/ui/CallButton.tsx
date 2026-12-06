import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { IconButton } from '../../../ui/IconButton';
import { startCall } from '../call';
import { claimLive } from '../exclusive';

export function CallButton({ channelId, channelName }: { channelId: number; channelName: string }) {
  const { t } = useTranslation('call');
  const router = useRouter();
  const start = async () => {
    if (!(await claimLive('call'))) return;
    router.push({ pathname: '/call/[id]', params: { id: String(channelId) } });
    void startCall({ channelId, channelName });
  };
  return <IconButton icon="phone" label={t('start')} onPress={() => void start()} testID="call-start" />;
}
