import { useRouter } from 'expo-router';
import { useState } from 'react';
import { endpointOf } from '../auth/password';
import { defaultServer } from '../auth/signIn';
import { PasswordSignIn } from '../screens/PasswordSignIn';
import { SignInForm } from '../screens/SignInForm';
import { DialogLayer } from '../ui/Dialog';

export default function AddAccount() {
  const router = useRouter();
  const [preset] = useState(defaultServer);
  const done = () => router.dismissTo('/');
  return (
    <>
      {preset ? <PasswordSignIn endpoint={endpointOf(preset)} onDone={done} /> : <SignInForm onDone={done} onBack={() => router.back()} />}
      <DialogLayer />
    </>
  );
}
