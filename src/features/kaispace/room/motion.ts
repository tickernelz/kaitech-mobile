import { Easing, makeMutable, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnUI } from 'react-native-worklets';
import { finite, record } from './model';

export type Spot = { x: SharedValue<number>; y: SharedValue<number> };
export const glideMs = 100;
export const drainMs = 50;

type Target = { spot: Spot; x: number; y: number };

function glideAll(targets: Target[]) {
  'worklet';
  for (const target of targets) {
    target.spot.x.set(withTiming(target.x, { duration: glideMs, easing: Easing.linear }));
    target.spot.y.set(withTiming(target.y, { duration: glideMs, easing: Easing.linear }));
  }
}

export class Motion {
  private spots = new Map<string, Spot>();
  private seqs = new Map<string, number>();
  private queued = new Map<string, Target>();
  private timer: ReturnType<typeof setTimeout> | null = null;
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

  private snap(id: string, x: number, y: number): void {
    this.queued.delete(id);
    const spot = this.spot(id, x, y);
    spot.x.set(x);
    spot.y.set(y);
  }

  private glide(id: string, x: number, y: number): void {
    if (this.still) {
      this.snap(id, x, y);
      return;
    }
    this.queued.set(id, { spot: this.spot(id, x, y), x, y });
    if (!this.timer) this.timer = setTimeout(() => this.drain(), drainMs);
  }

  drain(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.queued.size === 0) return;
    const targets = [...this.queued.values()];
    this.queued.clear();
    scheduleOnUI(glideAll, targets);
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
    this.glide(raw.id, x, y);
  }

  landed(payload: unknown, smooth: boolean): void {
    const raw = record(payload);
    const x = finite(raw?.x);
    const y = finite(raw?.y);
    if (typeof raw?.id !== 'string' || x === null || y === null) return;
    if (smooth) this.glide(raw.id, x, y);
    else this.snap(raw.id, x, y);
  }

  reset(players: { id: string; x: number; y: number }[]): void {
    this.seqs.clear();
    const keep = new Set(players.map((player) => player.id));
    for (const id of this.spots.keys()) if (!keep.has(id)) this.forget(id);
    for (const player of players) this.snap(player.id, player.x, player.y);
  }

  forget(id: string): void {
    this.spots.delete(id);
    this.seqs.delete(id);
    this.queued.delete(id);
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.queued.clear();
  }
}
