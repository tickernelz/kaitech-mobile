import i18n from '../../i18n';
import { confirm } from '../../ui/dialog';

export type LiveKind = 'call' | 'room';

export type LiveHolder = { live: () => boolean; end: () => Promise<void> };

export type SwitchAsk = (wanted: LiveKind, holding: LiveKind) => Promise<boolean>;

const holders = new Map<LiveKind, LiveHolder>();

export function holdLive(kind: LiveKind, holder: LiveHolder): () => void {
  holders.set(kind, holder);
  return () => {
    if (holders.get(kind) === holder) holders.delete(kind);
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
  for (const [holding, holder] of [...holders]) {
    if (holding === kind || !holder.live()) continue;
    if (!(await ask(kind, holding))) return false;
    if (!holder.live()) continue;
    await holder.end();
    if (holder.live()) return false;
  }
  return true;
}
