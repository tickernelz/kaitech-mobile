import * as Audio from 'expo-audio';
import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';
import { PermissionsAndroid, Platform } from 'react-native';
import { askPermission } from '../../ui/permission';

export async function ensureMicrophone(): Promise<boolean> {
  try {
    return await askPermission('microphone', Audio.getRecordingPermissionsAsync, Audio.requestRecordingPermissionsAsync, { settings: false });
  } catch {
    return false;
  }
}

export async function ensureCamera(): Promise<boolean> {
  try {
    return await askPermission('camera', ImagePicker.getCameraPermissionsAsync, ImagePicker.requestCameraPermissionsAsync, { settings: false });
  } catch {
    return false;
  }
}

export async function ensureBluetooth(): Promise<boolean> {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 31) return true;
  try {
    const permission = PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT;
    if (await PermissionsAndroid.check(permission)) return true;
    return (await PermissionsAndroid.request(permission)) === PermissionsAndroid.RESULTS.GRANTED;
  } catch {
    return false;
  }
}

export async function ensureNotifications(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    return await askPermission('notifications', Notifications.getPermissionsAsync, Notifications.requestPermissionsAsync, { settings: false });
  } catch {
    return false;
  }
}
