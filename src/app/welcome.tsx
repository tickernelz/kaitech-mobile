import { Redirect } from 'expo-router';
import { useState } from 'react';
import { endpointOf } from '../auth/password';
import { defaultServer } from '../auth/signIn';
import { PasswordSignIn } from '../screens/PasswordSignIn';

function stay() {}

export default function Welcome() {
  const [preset] = useState(defaultServer);
  if (!preset) return <Redirect href="/sign-in" />;
  return <PasswordSignIn endpoint={endpointOf(preset)} onDone={stay} />;
}
