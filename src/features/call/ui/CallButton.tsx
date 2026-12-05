import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { IconButton } from '../../../ui/IconButton';
import { startCall } from '../call';

export function CallButton({ channelId, channelName }: { channelId: number; channelName: string }) {
  const { t } = useTranslation('call');
  const router = useRouter();
  const start = () => {
    router.push({ pathname: '/call/[id]', params: { id: String(channelId) } });
    void startCall({ channelId, channelName });
  };
  return <IconButton icon="phone" label={t('start')} onPress={start} testID="call-start" />;
}
