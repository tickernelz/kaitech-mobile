import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import type { Account } from '../../auth/oauth';
import { roomHref } from './LobbyScreen';
import { onRoomOpenAction, reopenRoom, takeRoomOpen } from './web/presence';

export function RoomRuntime({ account }: { account: Account | null }) {
  const router = useRouter();
  useEffect(() => {
    if (!account) return;
    const take = async () => {
      const open = await takeRoomOpen();
      if (!open?.slug || (open.account && open.account !== account.id)) return;
      router.navigate(roomHref(open.slug, open.name || undefined));
      reopenRoom(open.slug);
    };
    void take();
    const stopListening = onRoomOpenAction(() => void take());
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') void take();
    });
    return () => {
      stopListening();
      subscription.remove();
    };
  }, [account, router]);
  return null;
}
