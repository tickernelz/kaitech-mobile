import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Linking, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError } from '../../api/odoo';
import { invalidate } from '../../api/resource';
import { useSession } from '../../auth/session';
import { space, useTheme } from '../../theme';
import { useErrorText } from '../../ui/Blocks';
import { Button } from '../../ui/Button';
import { inform } from '../../ui/dialog';
import { haptic } from '../../ui/haptic';
import { IconButton } from '../../ui/IconButton';
import { useBottomInset } from '../../ui/insets';
import { Pressable } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { useAlive } from '../../ui/useAlive';
import { punch } from './api';
import { forget, leastPersonShare, personShare, shrink } from './face';
import { markRecorded, pendingCheck, spendCheck } from './store';

const expiredCodes = new Set(['check_token_invalid', 'check_token_missing', 'direction_mismatch']);
const guide = { width: 250, height: 320, top: 88 };

export function FaceCameraScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { active } = useSession();
  const router = useRouter();
  const alive = useAlive();
  const errorText = useErrorText();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const files = useRef(new Set<string>());
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [top, setTop] = useState(guide.top);
  const bottom = useBottomInset(space.xxl + space.x20);

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain && permission.status === 'undetermined') void requestPermission();
  }, [permission, requestPermission]);

  useEffect(() => {
    const held = files.current;
    return () => held.forEach((uri) => forget(uri));
  }, []);

  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/attendance');
  };

  const expired = async () => {
    spendCheck();
    await inform({ title: t('attendance.photo.expiredTitle'), body: t('attendance.photo.expiredBody'), testID: 'attendance-photo-expired' });
    if (alive()) leave();
  };

  const drop = (uri: string | null) => {
    if (!uri) return;
    forget(uri);
    files.current.delete(uri);
  };

  const shoot = async () => {
    if (!active || busy || !ready) return;
    const check = pendingCheck(active.id);
    if (!check) {
      await expired();
      return;
    }
    setBusy(true);
    setHint(null);
    haptic.tick();
    let raw: string | null = null;
    let small: string | null = null;
    try {
      const shot = await camera.current?.takePictureAsync({ quality: 0.9 });
      if (!shot) throw new ApiError('photo_invalid', 400);
      raw = shot.uri;
      files.current.add(raw);
      const shrunk = await shrink(shot.uri, shot.width, shot.height);
      small = shrunk.uri;
      files.current.add(small);
      drop(raw);
      raw = null;
      const share = await personShare(shrunk.uri);
      if (share !== null && share < leastPersonShare) {
        haptic.error();
        setHint(t('attendance.photo.noFace'));
        return;
      }
      const done = await punch(active, check.token, check.direction, { uri: shrunk.uri, name: 'face.jpg', type: 'image/jpeg', size: shrunk.size });
      spendCheck();
      haptic.send();
      markRecorded({ account: active.id, attendance: done.attendance, direction: check.direction });
      invalidate(`${active.id}:attendance.`);
      if (alive()) leave();
    } catch (error) {
      haptic.error();
      if (error instanceof ApiError && expiredCodes.has(error.code)) {
        if (alive()) await expired();
        else spendCheck();
        return;
      }
      if (alive()) await inform({ title: t('attendance.photo.failedTitle'), body: errorText(error), testID: 'attendance-photo-failed' });
    } finally {
      drop(raw);
      drop(small);
      setBusy(false);
    }
  };

  const place = (event: LayoutChangeEvent) => {
    const height = event.nativeEvent.layout.height;
    setTop(height >= guide.top + guide.height + space.lg ? guide.top : Math.max(0, (height - guide.height) / 2));
  };

  const granted = permission?.granted === true;
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.fill, { backgroundColor: colors.camera }]} testID="attendance-photo">
      <View style={styles.bar}>
        <IconButton icon="back" label={t('row.back')} color={colors.onCamera} onPress={leave} testID="attendance-photo-back" />
        <Text variant="headline" accessibilityRole="header" numberOfLines={1} style={[styles.fill, { color: colors.onCamera }]}>
          {t('attendance.photo.title')}
        </Text>
        {granted ? (
          <IconButton icon="cameraFlip" label={t('attendance.photo.switch')} color={colors.onCamera} onPress={() => setFacing((side) => (side === 'front' ? 'back' : 'front'))} testID="attendance-photo-switch" />
        ) : null}
      </View>
      <View style={styles.preview} onLayout={place}>
        {granted ? (
          <>
            <CameraView ref={camera} style={StyleSheet.absoluteFill} facing={facing} onCameraReady={() => setReady(true)} testID="attendance-photo-camera" />
            <View pointerEvents="none" style={[styles.guide, { top, borderColor: colors.onCamera }]} testID="attendance-photo-guide" />
          </>
        ) : permission ? (
          <View style={styles.denied}>
            <Text variant="body" style={[styles.center, { color: colors.onCamera }]}>
              {t('attendance.photo.cameraOff')}
            </Text>
            <Button
              kind="secondary"
              label={permission.canAskAgain ? t('attendance.photo.allowCamera') : t('permission.openSettings')}
              onPress={() => void (permission.canAskAgain ? requestPermission() : Linking.openSettings())}
              testID="attendance-photo-allow"
            />
          </View>
        ) : null}
      </View>
      <View style={styles.hints}>
        <Text variant="bodyStrong" accessibilityLiveRegion="polite" style={[styles.center, { color: colors.onCamera }]} testID="attendance-photo-hint">
          {hint ?? t('attendance.photo.hint')}
        </Text>
        <Text variant="footnote" style={[styles.center, { color: colors.onCamera }]}>
          {t('attendance.photo.privacy')}
        </Text>
      </View>
      <View style={[styles.shutterRow, { paddingBottom: bottom }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('attendance.photo.take')}
          accessibilityState={{ disabled: !granted || !ready, busy }}
          disabled={!granted || !ready || busy}
          onPress={() => void shoot()}
          style={[styles.shutter, { borderColor: colors.onCamera, opacity: granted && ready ? 1 : 0.4 }]}
          testID="attendance-photo-take">
          {busy ? <ActivityIndicator color={colors.onCamera} /> : <View style={[styles.shutterCore, { backgroundColor: colors.onCamera }]} />}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingLeft: 2, paddingRight: space.x6, gap: space.xs },
  preview: { flex: 1, overflow: 'hidden', alignItems: 'center' },
  guide: { position: 'absolute', width: guide.width, height: guide.height, borderRadius: guide.width / 2, borderWidth: 2 },
  denied: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.lg, paddingHorizontal: space.xl },
  hints: { gap: space.xs, paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.x18, alignItems: 'center' },
  center: { textAlign: 'center' },
  shutterRow: { alignItems: 'center' },
  shutter: { width: 76, height: 76, borderRadius: 38, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  shutterCore: { width: 60, height: 60, borderRadius: 30 },
});
