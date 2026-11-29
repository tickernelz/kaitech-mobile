import { Stack } from 'expo-router';
import { useStackOptions } from '../../layout/stackOptions';
import { DialogLayer } from '../../ui/Dialog';

export default function SettingsLayout() {
  const stackOptions = useStackOptions();
  return (
    <>
      <Stack screenOptions={stackOptions} />
      <DialogLayer />
    </>
  );
}
