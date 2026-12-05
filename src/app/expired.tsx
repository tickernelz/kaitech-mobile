import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { removeAccount, useSession } from '../auth/session';
import { space } from '../theme';
import { Button } from '../ui/Button';
import { Screen } from '../ui/Screen';
import { Text } from '../ui/Text';

export default function Expired() {
  const { t } = useTranslation();
  const router = useRouter();
  const { active } = useSession();
  if (!active) return null;
  const host = active.origin.replace(/^https:\/\//, '');

  return (
    <Screen
      testID="expired"
      footer={
        <>
          <Button label={t('expired.signIn')} onPress={() => router.push('/expired-sign-in')} testID="expired-sign-in" />
          <Button kind="plain" label={t('expired.remove')} onPress={() => void removeAccount(active.id)} />
        </>
      }>
      <View style={styles.center}>
        <Text variant="title" accessibilityRole="header">
          {t('expired.title')}
        </Text>
        <Text tone="inkSoft">{t('expired.body', { server: host })}</Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', gap: space.md },
});
