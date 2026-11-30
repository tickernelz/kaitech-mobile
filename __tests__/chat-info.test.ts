jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => undefined } }));
import { chatInfoFrom, chatLink, memberActions, membersPageFrom, revisionsFrom, type ChatCan, type InfoMember } from '../src/features/chat/chatInfo';

const none: ChatCan = { editInfo: false, removeMembers: false, setRoles: false, transferOwnership: false, editInstructions: false, leave: true };
const owner: ChatCan = { editInfo: true, removeMembers: true, setRoles: true, transferOwnership: true, editInstructions: true, leave: true };
const admin: ChatCan = { ...owner, transferOwnership: false };

function person(role: InfoMember['role'], extra: Partial<InfoMember> = {}): InfoMember {
  return { memberId: 1, partnerId: 2, name: 'Rina', role, isSelf: false, isAgent: false, ...extra };
}

describe('chat info payload', () => {
  it('reads a group summary with its rights and instructions', () => {
    const info = chatInfoFrom({
      id: 41,
      type: 'group',
      name: 'Tim Gudang',
      description: '',
      member_count: 132,
      my_role: 'admin',
      parent: null,
      dm_peer: null,
      created_by: { partner_id: 7, name: 'Sari' },
      created_on: '2026-11-02 03:11:09',
      starred_count: 3,
      common_groups_count: null,
      can: { edit_info: true, remove_members: true, set_roles: false, transfer_ownership: false, edit_instructions: true, leave: true },
      instructions: { text: 'Jawab dalam bahasa Indonesia.', revision_id: 9, updated_by: { user_id: 7, name: 'Sari' }, updated_on: '2026-11-30 07:02:11', via: 'person', max_length: 2000 },
    });
    expect(info).toMatchObject({ id: 41, kind: 'group', memberCount: 132, myRole: 'admin', starred: 3, commonGroups: null, createdBy: 'Sari' });
    expect(info?.can).toEqual({ editInfo: true, removeMembers: true, setRoles: false, transferOwnership: false, editInstructions: true, leave: true });
    expect(info?.instructions).toEqual({ text: 'Jawab dalam bahasa Indonesia.', revisionId: 9, updatedBy: 'Sari', askedBy: null, updatedOn: Date.UTC(2026, 10, 30, 7, 2, 11), via: 'person', maxLength: 2000 });
  });

  it('reads a direct chat without roles and with its peer', () => {
    const info = chatInfoFrom({ id: 5, type: 'chat', member_count: 2, my_role: null, dm_peer: { partner_id: 9, name: 'Anindya' }, common_groups_count: 0, can: { edit_instructions: true }, instructions: { text: '', revision_id: null } });
    expect(info).toMatchObject({ kind: 'chat', myRole: null, peer: { partnerId: 9, name: 'Anindya' }, commonGroups: 0 });
    expect(info?.instructions.text).toBe('');
    expect(info?.instructions.revisionId).toBeNull();
  });

  it('refuses a payload without an id', () => {
    expect(chatInfoFrom({ type: 'group' })).toBeNull();
    expect(chatInfoFrom(null)).toBeNull();
  });

  it('drops member rows without ids and keeps the total of the whole list', () => {
    const page = membersPageFrom({ total: 132, members: [{ member_id: 501, partner_id: 7, name: 'Sari', role: 'owner', is_self: true }, { member_id: 0, partner_id: 8 }, { member_id: 502, partner_id: 9, name: 'Wira', role: null, is_agent: true }] });
    expect(page.total).toBe(132);
    expect(page.members).toEqual([
      { memberId: 501, partnerId: 7, name: 'Sari', role: 'owner', isSelf: true, isAgent: false },
      { memberId: 502, partnerId: 9, name: 'Wira', role: null, isSelf: false, isAgent: true },
    ]);
  });

  it('names who wrote each revision and when', () => {
    const page = revisionsFrom({ total: 2, revisions: [{ id: 4, text: 'A', author: { user_id: 1, name: 'Wira' }, asked_by: { user_id: 2, name: 'Sari' }, via: 'coworker', date: '2026-11-30 01:00:00', restored_from_id: null }] });
    expect(page.revisions[0]).toEqual({ id: 4, text: 'A', author: 'Wira', askedBy: 'Sari', date: Date.UTC(2026, 10, 30, 1), via: 'coworker', restoredFrom: null });
  });
});

describe('member actions follow the server rights', () => {
  it('lets a plain member only message the others', () => {
    expect(memberActions(person('admin'), none)).toEqual(['message']);
  });

  it('offers nothing on oneself', () => {
    expect(memberActions(person('member', { isSelf: true }), owner)).toEqual([]);
  });

  it('lets an admin remove members but not touch owners', () => {
    expect(memberActions(person('member'), admin)).toEqual(['message', 'admin', 'remove']);
    expect(memberActions(person('owner'), admin)).toEqual(['message']);
  });

  it('lets an owner hand over ownership but never to a Coworker', () => {
    expect(memberActions(person('admin'), owner)).toEqual(['message', 'member', 'owner', 'remove']);
    expect(memberActions(person('member', { isAgent: true }), owner)).toEqual(['admin', 'remove']);
    expect(memberActions(person('owner'), owner)).toEqual(['message', 'unown', 'remove']);
  });

  it('offers no role actions in a direct chat, where roles are null', () => {
    expect(memberActions(person(null), owner)).toEqual(['message']);
  });
});

describe('chat link', () => {
  it('points at the conversation on the web without a double slash', () => {
    expect(chatLink('https://lab0.kaitech.io/', 41)).toBe('https://lab0.kaitech.io/odoo/discuss?active_id=discuss.channel_41');
  });
});
