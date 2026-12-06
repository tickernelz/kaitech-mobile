import { memo } from 'react';
import { Image } from 'expo-image';

const face: number = require('../../assets/kaibot/avatar.png');
const mascot: number = require('../../assets/kaibot/mascot.png');

export const KaiBotAvatar = memo(function KaiBotAvatar({ size = 40 }: { size?: number }) {
  return <Image source={face} transition={0} accessible={false} importantForAccessibility="no" style={{ width: size, height: size }} testID="kaibot-avatar" />;
});

export function KaiBotMascot({ size = 144 }: { size?: number }) {
  return <Image source={mascot} transition={0} accessible={false} importantForAccessibility="no" style={{ width: size, height: size }} testID="kaibot-mascot" />;
}
