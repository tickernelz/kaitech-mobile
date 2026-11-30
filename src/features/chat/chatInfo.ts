import { rpc } from '../../api/odoo';
import { onAccountForgotten } from '../../auth/session';
import { run } from './messageActions';
import { utc } from './odoo';

export type ChatKind = 'chat' | 'group' | 'channel' | 'thread';
export type Role = 'owner' | 'admin' | 'member';
export type ChatCan = { editInfo: boolean; addMembers: boolean; removeMembers: boolean; setRoles: boolean; transferOwnership: boolean; editInstructions: boolean; editCoworker: boolean; leave: boolean };
export type CoworkerMode = 'mention' | 'every' | 'off';
export type Callers = 'everyone' | 'managers';
export type MuteChoice = '1h' | '8h' | 'until_on';
export type Setting<T> = { value: T | null; effective: T | null; source: 'own' | 'parent' | 'default' };
export type CoworkerSettings = {
  mode: Setting<CoworkerMode>;
  name: Setting<string>;
  callers: Setting<Callers>;
  mute: Setting<string> & { active: boolean };
  changedBy: string | null;
  askedBy: string | null;
  changedOn: number | null;
  nameLimit: number;
};
export type Heir = { memberId: number; partnerId: number; name: string };
export type Instructions = { text: string; revisionId: number | null; updatedBy: string | null; askedBy: string | null; updatedOn: number | null; via: string | null; maxLength: number };
export type ChatInfo = {
  id: number;
  kind: ChatKind;
  name: string;
  description: string;
  memberCount: number;
  myRole: Role | null;
  parent: { id: number; name: string } | null;
  peer: { partnerId: number; name: string } | null;
  createdBy: string | null;
  createdOn: number | null;
  starred: number | null;
  commonGroups: number | null;
  can: ChatCan;
  nextOwner: Heir | null;
  instructions: Instructions;
  coworker: CoworkerSettings | null;
  mediaCounts: Record<MediaKindTab, number>;
};
export type InfoMember = { memberId: number; partnerId: number; name: string; role: Role | null; isSelf: boolean; isAgent: boolean };
export type MembersPage = { total: number; members: InfoMember[] };
export type Revision = { id: number; setting: string; text: string; previous: string; author: string; askedBy: string | null; date: number; via: string; restoredFrom: number | null };
export type RevisionsPage = { total: number; revisions: Revision[] };
export type MemberAction = 'message' | 'admin' | 'member' | 'owner' | 'unown' | 'remove';

export type MediaKindTab = 'media' | 'docs' | 'links' | 'audio';
export type MediaItem = { attachmentId: number; messageId: number; name: string; mimetype: string; size: number; date: number; author: string | null; still: boolean };
export type LinkItem = { messageId: number; urls: string[]; date: number; author: string | null };
export type MediaPage = { total: number; items: MediaItem[]; links: LinkItem[] };
export const mediaKinds: MediaKindTab[] = ['media', 'docs', 'links', 'audio'];

export const membersPage = 50;

const kept = new Map<string, { info: ChatInfo; at: number }>();

function keptKey(accountId: string, channelId: number): string {
  return accountId + ':' + channelId;
}

export function keptInfo(accountId: string | null, channelId: number): { info: ChatInfo; at: number } | undefined {
  return accountId ? kept.get(keptKey(accountId, channelId)) : undefined;
}

export function keepInfo(accountId: string | null, channelId: number, info: ChatInfo, at: number) {
  if (accountId) kept.set(keptKey(accountId, channelId), { info, at });
}

export function forgetKeptInfo(accountId: string) {
  for (const key of [...kept.keys()]) if (key.startsWith(accountId + ':')) kept.delete(key);
}

onAccountForgotten(forgetKeptInfo);
export const mediaPage = 60;
export const revisionsPage = 20;

type Raw = Record<string, unknown>;

function isRecord(value: unknown): value is Raw {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function nameOf(value: unknown): string | null {
  return isRecord(value) && typeof value.name === 'string' ? value.name : null;
}

function role(value: unknown): Role | null {
  return value === 'owner' || value === 'admin' || value === 'member' ? value : null;
}

function when(value: unknown): number | null {
  const at = utc(value);
  return at || null;
}

const kinds: ChatKind[] = ['chat', 'group', 'channel', 'thread'];

export function instructionsFrom(value: unknown): Instructions {
  const raw = isRecord(value) ? value : {};
  return {
    text: str(raw.text),
    revisionId: num(raw.revision_id),
    updatedBy: nameOf(raw.updated_by),
    askedBy: nameOf(raw.asked_by),
    updatedOn: when(raw.updated_on),
    via: typeof raw.via === 'string' ? raw.via : null,
    maxLength: num(raw.max_length) ?? 2000,
  };
}

const sources = ['own', 'parent', 'default'] as const;

function setting<T>(value: unknown, allowed: (raw: unknown) => T | null): Setting<T> {
  const raw = isRecord(value) ? value : {};
  return { value: allowed(raw.value), effective: allowed(raw.effective), source: sources.find((source) => source === raw.source) ?? 'default' };
}

const modeOf = (raw: unknown): CoworkerMode | null => (raw === 'mention' || raw === 'every' || raw === 'off' ? raw : null);
const callersOf = (raw: unknown): Callers | null => (raw === 'everyone' || raw === 'managers' ? raw : null);
const textOf = (raw: unknown): string | null => (typeof raw === 'string' && raw ? raw : null);

export function coworkerFrom(value: unknown): CoworkerSettings | null {
  if (!isRecord(value)) return null;
  const mute = setting(value.mute, textOf);
  return {
    mode: setting(value.mode, modeOf),
    name: setting(value.name, textOf),
    callers: setting(value.callers, callersOf),
    mute: { ...mute, active: isRecord(value.mute) && value.mute.active === true },
    changedBy: nameOf(value.changed_by),
    askedBy: nameOf(value.asked_by),
    changedOn: when(value.changed_on),
    nameLimit: num(value.name_limit) ?? 40,
  };
}

export function chatInfoFrom(value: unknown): ChatInfo | null {
  if (!isRecord(value) || num(value.id) === null) return null;
  const can = isRecord(value.can) ? value.can : {};
  const parent = isRecord(value.parent) && num(value.parent.id) ? { id: num(value.parent.id) as number, name: str(value.parent.name) } : null;
  const peer = isRecord(value.dm_peer) && num(value.dm_peer.partner_id) ? { partnerId: num(value.dm_peer.partner_id) as number, name: str(value.dm_peer.name) } : null;
  return {
    id: num(value.id) as number,
    kind: kinds.find((kind) => kind === value.type) ?? 'group',
    name: str(value.name),
    description: str(value.description),
    memberCount: num(value.member_count) ?? 0,
    myRole: role(value.my_role),
    parent,
    peer,
    createdBy: nameOf(value.created_by),
    createdOn: when(value.created_on),
    starred: num(value.starred_count),
    commonGroups: num(value.common_groups_count),
    can: {
      editInfo: can.edit_info === true,
      addMembers: can.add_members === true,
      removeMembers: can.remove_members === true,
      setRoles: can.set_roles === true,
      transferOwnership: can.transfer_ownership === true,
      editInstructions: can.edit_instructions === true,
      editCoworker: can.edit_coworker === true,
      leave: can.leave === true,
    },
    nextOwner: heirFrom(value.next_owner),
    instructions: instructionsFrom(value.instructions),
    coworker: coworkerFrom(value.coworker),
    mediaCounts: countsFrom(value.media_counts),
  };
}

export type Away = { channelId: number; reason: 'off' | 'muted' | 'callers'; by: string | null; canTurnOn: boolean; message: string };

export function awayFrom(payload: unknown): Away | null {
  if (!isRecord(payload) || !isRecord(payload.kaitech_chat_coworker_away)) return null;
  const away = payload.kaitech_chat_coworker_away;
  const channelId = num(away.channel_id);
  const reason = away.reason === 'off' || away.reason === 'muted' || away.reason === 'callers' ? away.reason : null;
  if (!channelId || !reason) return null;
  return { channelId, reason, by: typeof away.by === 'string' ? away.by : nameOf(away.by), canTurnOn: away.can_turn_on === true, message: str(payload.message) };
}

function countsFrom(value: unknown): Record<MediaKindTab, number> {
  const raw = isRecord(value) ? value : {};
  return { media: num(raw.media) ?? 0, docs: num(raw.docs) ?? 0, links: num(raw.links) ?? 0, audio: num(raw.audio) ?? 0 };
}

export function mediaPageFrom(value: unknown): MediaPage {
  const raw = isRecord(value) ? value : {};
  const rows = (Array.isArray(raw.items) ? raw.items : []).filter(isRecord);
  const items = rows.flatMap((item): MediaItem[] => {
    const attachmentId = num(item.attachment_id);
    if (!attachmentId) return [];
    return [{ attachmentId, messageId: num(item.message_id) ?? 0, name: str(item.name), mimetype: str(item.mimetype), size: num(item.file_size) ?? 0, date: utc(item.date), author: nameOf(item.author), still: item.has_thumbnail === true }];
  });
  const links = rows.flatMap((item): LinkItem[] => {
    const messageId = num(item.message_id);
    const urls = Array.isArray(item.urls) ? item.urls.filter((url): url is string => typeof url === 'string' && /^https?:\/\//i.test(url)) : [];
    if (!messageId || num(item.attachment_id) || !urls.length) return [];
    return [{ messageId, urls, date: utc(item.date), author: nameOf(item.author) }];
  });
  return { total: num(raw.total) ?? items.length + links.length, items, links };
}

const drawableImages = ['image/bmp', 'image/gif', 'image/jpeg', 'image/png', 'image/webp'];

export function drawable(item: Pick<MediaItem, 'mimetype' | 'still' | 'size'>): boolean {
  if (item.size <= 0) return false;
  const mimetype = item.mimetype.toLowerCase();
  return mimetype.startsWith('video/') ? item.still : drawableImages.includes(mimetype);
}

export function monthKey(at: number): string {
  if (!at) return '';
  const date = new Date(at);
  return date.getUTCFullYear() + '-' + String(date.getUTCMonth() + 1).padStart(2, '0');
}

export function byMonth<T extends { date: number }>(rows: T[]): { key: string; rows: T[] }[] {
  const groups: { key: string; rows: T[] }[] = [];
  for (const row of rows) {
    const key = monthKey(row.date);
    const last = groups[groups.length - 1];
    if (last?.key === key) last.rows.push(row);
    else groups.push({ key, rows: [row] });
  }
  return groups;
}

export function fetchMedia(channelId: number, kind: MediaKindTab, offset: number) {
  return run(async (account) => mediaPageFrom(await rpc<unknown>(account, 'discuss.channel', 'kaitech_chat_media', [[channelId], kind], { offset, limit: mediaPage })));
}

export function heirFrom(value: unknown): Heir | null {
  if (!isRecord(value)) return null;
  const memberId = num(value.member_id);
  const partnerId = num(value.partner_id);
  return memberId && partnerId ? { memberId, partnerId, name: str(value.name) } : null;
}

export function membersPageFrom(value: unknown): MembersPage {
  const raw = isRecord(value) ? value : {};
  const members = (Array.isArray(raw.members) ? raw.members : []).filter(isRecord).flatMap((member): InfoMember[] => {
    const memberId = num(member.member_id);
    const partnerId = num(member.partner_id);
    if (!memberId || !partnerId) return [];
    return [{ memberId, partnerId, name: str(member.name), role: role(member.role), isSelf: member.is_self === true, isAgent: member.is_agent === true }];
  });
  return { total: num(raw.total) ?? members.length, members };
}

export function revisionsFrom(value: unknown): RevisionsPage {
  const raw = isRecord(value) ? value : {};
  const revisions = (Array.isArray(raw.revisions) ? raw.revisions : []).filter(isRecord).flatMap((revision): Revision[] => {
    const id = num(revision.id);
    if (!id) return [];
    return [{ id, setting: str(revision.setting) || 'instructions', text: str(revision.text), previous: str(revision.previous), author: nameOf(revision.author) ?? '', askedBy: nameOf(revision.asked_by), date: utc(revision.date), via: str(revision.via), restoredFrom: num(revision.restored_from_id) }];
  });
  return { total: num(raw.total) ?? revisions.length, revisions };
}

export function memberActions(member: InfoMember, can: ChatCan): MemberAction[] {
  if (member.isSelf) return [];
  const actions: MemberAction[] = member.isAgent ? [] : ['message'];
  if (member.role === null) return actions;
  if (member.isAgent) return can.removeMembers ? [...actions, 'remove'] : actions;
  if (can.setRoles && member.role === 'member') actions.push('admin');
  if (can.setRoles && member.role === 'admin') actions.push('member');
  if (can.transferOwnership && member.role !== 'owner') actions.push('owner');
  if (can.transferOwnership && member.role === 'owner') actions.push('unown');
  if (can.removeMembers && (member.role === 'member' || can.transferOwnership)) actions.push('remove');
  return actions;
}

export function chatLink(origin: string, channelId: number): string {
  return origin.replace(/\/+$/, '') + '/odoo/discuss?active_id=discuss.channel_' + channelId;
}

export function fetchChatInfo(channelId: number) {
  return run(async (account) => {
    const info = chatInfoFrom(await rpc<unknown>(account, 'discuss.channel', 'kaitech_chat_info', [[channelId]]));
    if (!info) throw new Error('chat info');
    return info;
  });
}

export function fetchMembers(channelId: number, search: string, offset: number) {
  return run(async (account) => membersPageFrom(await rpc<unknown>(account, 'discuss.channel', 'kaitech_chat_members', [[channelId]], { search, offset, limit: membersPage })));
}

export function setMemberRole(channelId: number, memberId: number, next: Role) {
  return run(async (account) => role(await rpc<unknown>(account, 'discuss.channel', 'kaitech_chat_set_role', [[channelId], memberId, next])));
}

export function removeMember(channelId: number, memberId: number) {
  return run(async (account) => rpc<boolean>(account, 'discuss.channel', 'kaitech_chat_remove_member', [[channelId], memberId]));
}

export function writeInstructions(channelId: number, text: string) {
  return run(async (account) => instructionsFrom(await rpc<unknown>(account, 'discuss.channel', 'kaitech_chat_set_instructions', [[channelId], text])));
}

export function fetchRevisions(channelId: number, offset: number, setting: string | null = 'instructions') {
  return run(async (account) => revisionsFrom(await rpc<unknown>(account, 'discuss.channel', 'kaitech_chat_instruction_revisions', [[channelId]], { offset, limit: revisionsPage, setting })));
}

export function restoreRevision(channelId: number, revisionId: number) {
  return run(async (account) => rpc<unknown>(account, 'discuss.channel', 'kaitech_chat_restore_instructions', [[channelId], revisionId]));
}

export type CoworkerValues = Partial<{ mode: CoworkerMode | null; name: string | null; callers: Callers | null; mute: MuteChoice | null }>;

export function setCoworker(channelId: number, values: CoworkerValues) {
  return run(async (account) => coworkerFrom(await rpc<unknown>(account, 'discuss.channel', 'kaitech_chat_set_coworker_settings', [[channelId], values])));
}

export function resetCoworker(channelId: number) {
  return run(async (account) => coworkerFrom(await rpc<unknown>(account, 'discuss.channel', 'kaitech_chat_reset_coworker_settings', [[channelId]])));
}

export function leaveChat(channelId: number, heirMemberId: number | null) {
  return run(async (account) => {
    const raw = await rpc<unknown>(account, 'discuss.channel', 'kaitech_chat_leave', [[channelId]], { heir_member_id: heirMemberId });
    return { left: isRecord(raw) && raw.left === true, newOwner: heirFrom(isRecord(raw) ? raw.new_owner : null) };
  });
}

export function undoValues(settings: CoworkerSettings, keys: (keyof CoworkerValues)[]): CoworkerValues | null {
  const before: CoworkerValues = {};
  for (const key of keys) {
    if (key === 'mute') {
      if (settings.mute.active && !settings.mute.effective?.startsWith('9999')) return null;
      before.mute = settings.mute.active ? 'until_on' : null;
    } else if (key === 'mode') before.mode = settings.mode.value;
    else if (key === 'name') before.name = settings.name.value;
    else before.callers = settings.callers.value;
  }
  return before;
}
