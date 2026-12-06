import { requireOptionalNativeModule } from 'expo';
import { File } from 'expo-file-system';
import { shrinkToJpeg } from '../media/shrink';

type NativeEffects = { personShare?: (uri: string) => Promise<number | null>; prepareBlur?: () => Promise<boolean> };

export const longestSide = 1024;
export const leastPersonShare = 0.08;

export function warmFaceCheck() {
  void requireOptionalNativeModule<NativeEffects>('KaitechVideoEffects')?.prepareBlur?.().catch(() => false);
}

export async function personShare(uri: string): Promise<number | null> {
  const module = requireOptionalNativeModule<NativeEffects>('KaitechVideoEffects');
  if (!module?.personShare) return null;
  const share = await module.personShare(uri).catch(() => null);
  return typeof share === 'number' && Number.isFinite(share) ? share : null;
}

export function forget(uri: string | null | undefined) {
  if (!uri) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    return;
  }
}

export async function shrink(uri: string, width: number, height: number): Promise<{ uri: string; size: number }> {
  const done = await shrinkToJpeg(uri, width, height, longestSide);
  return { uri: done, size: new File(done).size ?? 0 };
}
