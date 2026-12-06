import { Easing, makeMutable, withTiming, type SharedValue } from 'react-native-reanimated';
import { finite, record } from './model';

export type Spot = { x: SharedValue<number>; y: SharedValue<number> };
export const glideMs = 100;

const glide = { duration: glideMs, easing: Easing.linear };

export class Motion {
  private spots = new Map<string, Spot>();
  private seqs = new Map<string, number>();
  private still = false;

  setStill(still: boolean): void {
    this.still = still;
  }

  spot(id: string, x = 0, y = 0): Spot {
    let found = this.spots.get(id);
    if (!found) {
      found = { x: makeMutable(x), y: makeMutable(y) };
      this.spots.set(id, found);
    }
    return found;
  }

  place(id: string, x: number, y: number, smooth: boolean): void {
    const spot = this.spot(id, x, y);
    if (smooth && !this.still) {
      spot.x.set(withTiming(x, glide));
      spot.y.set(withTiming(y, glide));
    } else {
      spot.x.set(x);
      spot.y.set(y);
    }
  }

  moved(payload: unknown): void {
    const raw = record(payload);
    const x = finite(raw?.x);
    const y = finite(raw?.y);
    if (typeof raw?.id !== 'string' || x === null || y === null) return;
    const seq = typeof raw.seq === 'number' && Number.isSafeInteger(raw.seq) ? raw.seq : null;
    const last = this.seqs.get(raw.id);
    if (seq !== null && last !== undefined && seq <= last) return;
    if (seq !== null) this.seqs.set(raw.id, seq);
    this.place(raw.id, x, y, true);
  }

  landed(payload: unknown, smooth: boolean): void {
    const raw = record(payload);
    const x = finite(raw?.x);
    const y = finite(raw?.y);
    if (typeof raw?.id === 'string' && x !== null && y !== null) this.place(raw.id, x, y, smooth);
  }

  reset(players: { id: string; x: number; y: number }[]): void {
    this.seqs.clear();
    const keep = new Set(players.map((player) => player.id));
    for (const id of this.spots.keys()) if (!keep.has(id)) this.spots.delete(id);
    for (const player of players) this.place(player.id, player.x, player.y, false);
  }

  forget(id: string): void {
    this.spots.delete(id);
    this.seqs.delete(id);
  }
}
