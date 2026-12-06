export type Facing = 'user' | 'environment';

type Restartable = { restartTrack?: (options: { facingMode: Facing }) => Promise<void> };
type Publications = { trackPublications: Map<string, { source?: string; track?: unknown }> };

export async function restartFacing(participant: Publications, facing: Facing): Promise<boolean> {
  for (const publication of participant.trackPublications.values()) {
    if (publication.source !== 'camera') continue;
    const track = publication.track as Restartable | undefined;
    if (!track?.restartTrack) return false;
    await track.restartTrack({ facingMode: facing });
    return true;
  }
  return false;
}
