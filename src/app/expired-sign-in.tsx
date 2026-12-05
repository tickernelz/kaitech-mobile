import { useSession } from '../auth/session';
import { PasswordSignIn } from '../screens/PasswordSignIn';

function stay() {}

export default function ExpiredSignIn() {
  const { active } = useSession();
  if (!active) return null;
  return <PasswordSignIn endpoint={{ origin: active.origin, db: active.db }} initialLogin={active.login} onDone={stay} />;
}
