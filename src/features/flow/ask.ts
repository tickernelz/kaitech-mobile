import type { Href } from 'expo-router';
import type { TFunction } from 'i18next';
import { flowName, type FlowMeta } from './model';

export function askHref(programme: number, flow: FlowMeta, t: TFunction): Href {
  return { pathname: '/program/[id]/coworker', params: { id: String(programme), prefill: t('flow.askPrefill', { name: flowName(flow), id: flow.id }) } };
}
