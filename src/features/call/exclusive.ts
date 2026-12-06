import i18n from '../../i18n';
import { confirm } from '../../ui/dialog';

export type LiveKind = 'call' | 'room';

export type LiveHolder = { live: () => boolean; end: () => Promise<void> };

export type SwitchAsk = (wanted: LiveKind, holding: LiveKind) => Promise<boolean>;

type Held = { kind: LiveKind; holder: LiveHolder };

const holders = new Set<Held>();

export function holdLive(kind: LiveKind, holder: LiveHolder): () => void {
  const held = { kind, holder };
  holders.add(held);
  return () => {
    holders.delete(held);
  };
}

export function askToSwitch(wanted: LiveKind, holding: LiveKind): Promise<boolean> {
  return confirm({
    title: i18n.t(`call:switch.${holding}.title`),
    body: i18n.t(`call:switch.${holding}.body`),
    confirm: i18n.t(`call:switch.${holding}.confirm`),
    cancel: i18n.t(`call:switch.stay.${holding}`),
    danger: true,
    icon: holding === 'call' ? 'phoneEnd' : 'leave',
    testID: `live-switch-${wanted}`,
  });
}

export async function claimLive(kind: LiveKind, ask: SwitchAsk = askToSwitch): Promise<boolean> {
  const others = [...holders].filter((held) => held.kind !== kind && held.holder.live());
  for (const holding of new Set(others.map((held) => held.kind))) {
    if (!(await ask(kind, holding))) return false;
  }
  for (const { holder } of others) {
    if (!holder.live()) continue;
    await holder.end();
    if (holder.live()) return false;
  }
  return true;
}
