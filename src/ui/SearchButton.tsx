import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useCan } from '../auth/useAccess';
import { IconButton } from './IconButton';

export function SearchButton() {
  const { t } = useTranslation();
  const router = useRouter();
  const team = useCan('team');
  return team ? <IconButton icon="search" label={t('search.open')} onPress={() => router.push('/search')} testID="open-search" /> : null;
}

export function SettingsButton() {
  const { t } = useTranslation();
  const router = useRouter();
  return <IconButton icon="settings" label={t('tabs.profile')} onPress={() => router.push('/settings')} testID="open-settings" />;
}
