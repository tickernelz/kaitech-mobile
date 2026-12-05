import { useLocalSearchParams } from 'expo-router';
import { CodeScreen } from '../../../features/contracts/CodeScreen';
import { codeLength } from '../../../features/contracts/api';
import { idParam, textParam } from '../../../features/discovery/params';

export default function ContractCodeRoute() {
  const params = useLocalSearchParams<{ id: string; challenge: string; email?: string; expires?: string; resend?: string }>();
  const id = idParam(params.id);
  const challenge = idParam(params.challenge);
  if (!id || !challenge) return null;
  return (
    <CodeScreen
      key={`${id}-${challenge}`}
      id={id}
      start={{ id: challenge, emailMasked: textParam(params.email) ?? '', expiresAt: textParam(params.expires) ?? null, resendAfter: textParam(params.resend) ?? null, length: codeLength }}
    />
  );
}
