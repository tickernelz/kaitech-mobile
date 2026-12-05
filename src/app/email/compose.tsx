import { useLocalSearchParams } from 'expo-router';
import { idParam } from '../../features/discovery/params';
import type { ComposeMode } from '../../features/email/api';
import { ComposeScreen } from '../../features/email/ComposeScreen';

const modes: ComposeMode[] = ['new', 'reply', 'reply_all', 'forward'];

export default function EmailComposeRoute() {
  const params = useLocalSearchParams<{ mode?: string; mailbox?: string; message?: string }>();
  const mode = modes.find((one) => one === params.mode) ?? 'new';
  const mailbox = idParam(params.mailbox);
  const message = idParam(params.message);
  if (mode === 'new' ? !mailbox : !message) return null;
  return <ComposeScreen mode={mode} mailbox={mailbox} message={message} />;
}
