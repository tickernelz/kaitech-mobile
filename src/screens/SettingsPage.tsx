import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import { space } from '../theme';
import { IconButton } from '../ui/IconButton';
import { PushHeader } from '../ui/PushHeader';
import { Screen } from '../ui/Screen';

export function SettingsPage({ title, children, testID, root = false }: { title: string; children: ReactNode; testID: string; root?: boolean }) {
  const { t } = useTranslation();
  const router = useRouter();
  const close = root ? <IconButton icon="close" label={t('settings.close')} onPress={() => router.back()} testID="settings-close" /> : undefined;
  return (
    <Screen scroll testID={testID} contentStyle={styles.content} header={<PushHeader title={title} back={!root} actions={close} />}>
      {children}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: space.xxxl, gap: space.xl },
});
