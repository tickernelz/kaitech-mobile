import { rpc } from '../../api/odoo';
import { run } from './messageActions';
import { utc } from './odoo';

export type ChatKind = 'chat' | 'group' | 'channel' | 'thread';
export type Role = 'owner' | 'admin' | 'member';
export type ChatCan = { editInfo: boolean; removeMembers: boolean; setRoles: boolean; transferOwnership: boolean; editInstructions: boolean; leave: boolean };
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
  instructions: Instructions;
};
export type InfoMember = { memberId: number; partnerId: number; name: string; role: Role | null; isSelf: boolean; isAgent: boolean };
export type MembersPage = { total: number; members: InfoMember[] };
export type Revision = { id: number; text: string; author: string; askedBy: string | null; date: number; via: string; restoredFrom: number | null };
export type RevisionsPage = { total: number; revisions: Revision[] };
export type MemberAction = 'message' | 'admin' | 'member' | 'owner' | 'unown' | 'remove';

export const membersPage = 50;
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
      removeMembers: can.remove_members === true,
      setRoles: can.set_roles === true,
      transferOwnership: can.transfer_ownership === true,
      editInstructions: can.edit_instructions === true,
      leave: can.leave === true,
    },
    instructions: instructionsFrom(value.instructions),
  };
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
    return [{ id, text: str(revision.text), author: nameOf(revision.author) ?? '', askedBy: nameOf(revision.asked_by), date: utc(revision.date), via: str(revision.via), restoredFrom: num(revision.restored_from_id) }];
  });
  return { total: num(raw.total) ?? revisions.length, revisions };
}

export function memberActions(member: InfoMember, can: ChatCan): MemberAction[] {
  if (member.isSelf) return [];
  const actions: MemberAction[] = member.isAgent ? [] : ['message'];
  if (member.role === null) return actions;
  if (can.setRoles && member.role === 'member') actions.push('admin');
  if (can.setRoles && member.role === 'admin') actions.push('member');
  if (can.transferOwnership && member.role !== 'owner' && !member.isAgent) actions.push('owner');
  if (can.transferOwnership && member.role === 'owner') actions.push('unown');
  if (can.removeMembers && (member.role !== 'owner' || can.transferOwnership)) actions.push('remove');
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

export function fetchRevisions(channelId: number, offset: number) {
  return run(async (account) => revisionsFrom(await rpc<unknown>(account, 'discuss.channel', 'kaitech_chat_instruction_revisions', [[channelId]], { offset, limit: revisionsPage })));
}

export function restoreRevision(channelId: number, revisionId: number) {
  return run(async (account) => instructionsFrom(await rpc<unknown>(account, 'discuss.channel', 'kaitech_chat_restore_instructions', [[channelId], revisionId])));
}
