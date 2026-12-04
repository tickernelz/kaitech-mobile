import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { IconButton } from './IconButton';

export function BackButton({ onPress, fallback = '/' }: { onPress?: () => void; fallback?: Href }) {
  const { t } = useTranslation();
  const router = useRouter();
  return <IconButton icon="back" label={t('app.back')} onPress={onPress ?? (() => (router.canGoBack() ? router.back() : router.replace(fallback)))} testID="header-back" />;
}
