import { getRecordingPermissionsAsync, requestRecordingPermissionsAsync } from 'expo-audio';
import { Camera } from 'expo-camera';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, Linking, ScrollView, StyleSheet, View } from 'react-native';
import { getSession, markOnboarded } from '../auth/session';
import { refreshPush } from '../features/chat/push';
import { space, stroke, useTheme } from '../theme';
import { Button } from '../ui/Button';
import { haptic } from '../ui/haptic';
import { useBottomInset } from '../ui/insets';
import { Divider, Section, ToggleRow } from '../ui/List';
import { offerSettings, type PermissionKind, type PermissionState } from '../ui/permission';
import { PushHeader } from '../ui/PushHeader';
import { RowIcon } from '../ui/RowIcon';
import { Text } from '../ui/Text';
import type { IconName } from '../ui/icons';

type Access = { read: () => Promise<PermissionState>; request: () => Promise<PermissionState> };

const kinds: PermissionKind[] = ['notifications', 'microphone', 'location', 'camera'];

const icons: Record<PermissionKind, IconName> = { notifications: 'bell', microphone: 'mic', location: 'location', camera: 'camera' };

const access: Record<PermissionKind, Access> = {
  notifications: { read: Notifications.getPermissionsAsync, request: () => Notifications.requestPermissionsAsync() },
  microphone: { read: getRecordingPermissionsAsync, request: requestRecordingPermissionsAsync },
  location: { read: Location.getForegroundPermissionsAsync, request: Location.requestForegroundPermissionsAsync },
  camera: { read: Camera.getCameraPermissionsAsync, request: Camera.requestCameraPermissionsAsync },
};

type States = Partial<Record<PermissionKind, PermissionState>>;

async function readAll(): Promise<States> {
  const entries = await Promise.all(
    kinds.map(async (kind) => {
      try {
        const { granted, canAskAgain } = await access[kind].read();
        return [kind, { granted, canAskAgain }] as const;
      } catch {
        return [kind, { granted: false, canAskAgain: false }] as const;
      }
    }),
  );
  return Object.fromEntries(entries);
}

export function PermissionsIntro() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const bottomInset = useBottomInset(space.lg);
  const [states, setStates] = useState<States>({});
  const [asking, setAsking] = useState<PermissionKind | null>(null);

  const refresh = useCallback(() => readAll().then(setStates), []);

  useEffect(() => {
    void refresh();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') void refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  const toggle = async (kind: PermissionKind) => {
    const state = states[kind];
    if (!state || asking) return;
    if (state.granted) {
      await Linking.openSettings();
      return;
    }
    if (!state.canAskAgain) {
      await offerSettings(kind);
      return;
    }
    setAsking(kind);
    try {
      const { granted, canAskAgain } = await access[kind].request();
      setStates((current) => ({ ...current, [kind]: { granted, canAskAgain } }));
      if (granted) haptic.tick();
      const accountId = getSession().activeId;
      if (granted && kind === 'notifications' && accountId) void refreshPush(accountId);
    } catch {
      await refresh();
    } finally {
      setAsking(null);
    }
  };

  return (
    <View style={[styles.fill, { backgroundColor: colors.canvas }]} testID="permissions">
      <PushHeader title={t('permissionsIntro.title')} onBack={() => router.back()} testID="permissions-header" />
      <ScrollView contentContainerStyle={styles.content}>
        <Text tone="inkSoft">{t('permissionsIntro.body')}</Text>
        <Section>
          {kinds.map((kind, index) => (
            <View key={kind}>
              {index > 0 ? <Divider inset={64} /> : null}
              <ToggleRow
                leading={<RowIcon name={icons[kind]} />}
                title={t(`permissionsIntro.${kind}`)}
                detail={t(`permissionsIntro.${kind}Detail`)}
                detailVariant="callout"
                value={states[kind]?.granted === true}
                disabled={!states[kind] || asking !== null}
                onChange={() => void toggle(kind)}
                testID={`permissions-${kind}`}
              />
            </View>
          ))}
        </Section>
      </ScrollView>
      <View style={[styles.actions, { backgroundColor: colors.surface, borderTopColor: colors.line, paddingBottom: bottomInset }]}>
        <Button label={t('permissionsIntro.continue')} onPress={markOnboarded} testID="permissions-continue" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: space.lg, gap: space.lg },
  actions: { borderTopWidth: stroke.thin, paddingTop: space.x10, paddingHorizontal: space.lg },
});
