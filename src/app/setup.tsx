import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, SlideInLeft, SlideInRight, SlideOutLeft, SlideOutRight } from 'react-native-reanimated';
import { markOnboarded } from '../auth/session';
import { setLockEnabled, useLock } from '../lock/lock';
import { useLockLabel } from '../lock/useLockLabel';
import { LanguageChoices } from '../screens/LanguageChoices';
import { space } from '../theme';
import { duration, easing, useMotion } from '../theme/motion';
import { Button } from '../ui/Button';
import { Screen } from '../ui/Screen';
import { Text } from '../ui/Text';

type Step = 'language' | 'lock';

export default function Setup() {
  const { t } = useTranslation();
  const router = useRouter();
  const lock = useLock();
  const { method, label, ready } = useLockLabel();
  const [step, setStep] = useState<Step>('language');
  const [busy, setBusy] = useState(false);
  const [returned, setReturned] = useState(false);
  const steps: Step[] = method ? ['language', 'lock'] : ['language'];
  const index = steps.indexOf(step);
  const last = index === steps.length - 1;
  const enter = useMotion(
    index > 0 ? SlideInRight.duration(duration.axis).easing(easing.expo) : returned ? SlideInLeft.duration(duration.axis).easing(easing.expo) : FadeIn.duration(duration.hero),
  );
  const exit = useMotion(index > 0 ? SlideOutRight.duration(duration.slow).easing(easing.exit) : SlideOutLeft.duration(duration.slow).easing(easing.exit));
  const previous = index > 0 ? steps[index - 1] : null;
  useFocusEffect(
    useCallback(() => {
      if (!previous) return;
      const back = BackHandler.addEventListener('hardwareBackPress', () => {
        if (busy) return true;
        setReturned(true);
        setStep(previous);
        return true;
      });
      return () => back.remove();
    }, [busy, previous]),
  );
  const fadeIn = useMotion(FadeIn);
  const fadeOut = useMotion(FadeOut);

  const toPermissions = () => router.push('/permissions');

  const turnOnLock = async () => {
    setBusy(true);
    try {
      if (await setLockEnabled(true, t('lock.prompt'), t('settings.cancel'))) toPermissions();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      scroll
      testID="setup"
      footer={
        step === 'lock' && !lock.enabled ? (
          <>
            <Button label={t('wizard.lockEnable')} busy={busy} onPress={() => void turnOnLock()} testID="setup-lock-enable" />
            <Button kind="plain" label={t('wizard.lockLater')} onPress={toPermissions} disabled={busy} testID="setup-lock-later" />
          </>
        ) : (
          <Button
            label={t('wizard.next')}
            disabled={!ready}
            onPress={() => (last ? toPermissions() : setStep(steps[index + 1]))}
            testID="setup-next"
          />
        )
      }>
      <View style={styles.top}>
        <Text variant="label" tone="inkSoft" testID="setup-step">
          {steps.length > 1 ? t('wizard.step', { current: index + 1, total: steps.length }) : ''}
        </Text>
        <Button kind="plain" label={t('wizard.skip')} onPress={markOnboarded} style={styles.skip} testID="setup-skip" />
      </View>
      <Animated.View key={step} entering={enter} exiting={exit} style={styles.step}>
        {step === 'language' ? (
          <>
            <Text variant="title" accessibilityRole="header">
              {t('wizard.languageTitle')}
            </Text>
            <Text tone="inkSoft">{t('wizard.languageBody')}</Text>
            <LanguageChoices />
          </>
        ) : (
          <Animated.View entering={fadeIn} exiting={fadeOut} style={styles.step}>
            <Text variant="title" accessibilityRole="header">
              {t('wizard.lockTitle')}
            </Text>
            <Text tone="inkSoft">{t('wizard.lockBody', { method: label })}</Text>
          </Animated.View>
        )}
      </Animated.View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  skip: { minHeight: 44, paddingHorizontal: space.sm },
  step: { gap: space.lg },
});
