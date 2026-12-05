import { useSession } from '../auth/session';
import { signIn } from '../auth/signIn';
import { useLanguage } from '../i18n';
import { PasswordSignIn } from '../screens/PasswordSignIn';

function stay() {}

export default function ExpiredSignIn() {
  const { active } = useSession();
  const { language } = useLanguage();
  if (!active) return null;
  return (
    <PasswordSignIn
      endpoint={{ origin: active.origin, db: active.db }}
      initialLogin={active.login}
      onDone={stay}
      onUnsupported={() => signIn(active.origin, active.db, language)}
    />
  );
}
