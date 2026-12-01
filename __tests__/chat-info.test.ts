jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => undefined } }));
import { awayFrom, byMonth, drawable, forgetKeptInfo, keepInfo, keptInfo, mediaPageFrom, chatInfoFrom, chatLink, coworkerFrom, memberActions, membersPageFrom, revisionsFrom, undoValues, type ChatCan, type InfoMember } from '../src/features/chat/chatInfo';

const none: ChatCan = { editInfo: false, addMembers: false, removeMembers: false, setRoles: false, transferOwnership: false, editInstructions: false, editCoworker: false, leave: true };
const owner: ChatCan = { editInfo: true, addMembers: true, removeMembers: true, setRoles: true, transferOwnership: true, editInstructions: true, editCoworker: true, leave: true };
const admin: ChatCan = { ...owner, setRoles: false, transferOwnership: false };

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
    expect(info?.can).toEqual({ editInfo: true, addMembers: false, removeMembers: true, setRoles: false, transferOwnership: false, editInstructions: true, editCoworker: false, leave: true });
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
    expect(page.revisions[0]).toEqual({ id: 4, setting: 'instructions', previous: '', text: 'A', author: 'Wira', askedBy: 'Sari', date: Date.UTC(2026, 10, 30, 1), via: 'coworker', restoredFrom: null });
  });
});

describe('member actions follow the server rights', () => {
  it('lets a plain member only message the others', () => {
    expect(memberActions(person('admin'), none)).toEqual(['message']);
  });

  it('offers nothing on oneself', () => {
    expect(memberActions(person('member', { isSelf: true }), owner)).toEqual([]);
  });

  it('lets an admin remove plain members only and change no role', () => {
    expect(memberActions(person('member'), admin)).toEqual(['message', 'remove']);
    expect(memberActions(person('admin'), admin)).toEqual(['message']);
    expect(memberActions(person('owner'), admin)).toEqual(['message']);
  });

  it('lets an owner hand over ownership but never give a Coworker a role', () => {
    expect(memberActions(person('admin'), owner)).toEqual(['message', 'member', 'owner', 'remove']);
    expect(memberActions(person('member', { isAgent: true }), owner)).toEqual(['remove']);
    expect(memberActions(person('owner'), owner)).toEqual(['message', 'unown', 'remove']);
  });

  it('offers no role actions in a direct chat, where roles are null', () => {
    expect(memberActions(person(null), owner)).toEqual(['message']);
  });
});

describe('Coworker settings', () => {
  const raw = {
    mode: { value: null, effective: 'every', source: 'parent' },
    name: { value: 'Kai', effective: 'Kai', source: 'own' },
    callers: { value: null, effective: 'everyone', source: 'default' },
    mute: { value: null, effective: null, source: 'default', active: false },
    changed_by: { user_id: 7, name: 'Sari' },
    asked_by: null,
    changed_on: '2026-11-30 08:01:00',
    name_limit: 40,
  };

  it('keeps what is set here apart from what holds and where it comes from', () => {
    const settings = coworkerFrom(raw);
    expect(settings?.mode).toEqual({ value: null, effective: 'every', source: 'parent' });
    expect(settings?.name).toEqual({ value: 'Kai', effective: 'Kai', source: 'own' });
    expect(settings).toMatchObject({ changedBy: 'Sari', askedBy: null, nameLimit: 40, mute: { active: false } });
    expect(chatInfoFrom({ id: 1, type: 'group', coworker: raw, next_owner: { member_id: 4, partner_id: 9, name: 'Rina' } })).toMatchObject({ nextOwner: { memberId: 4, partnerId: 9, name: 'Rina' } });
  });

  it('undoes a change back to the value set here, following the parent when none was set', () => {
    const settings = coworkerFrom(raw);
    expect(settings && undoValues(settings, ['mode', 'name'])).toEqual({ mode: null, name: 'Kai' });
  });

  it('offers no undo for leaving a timed mute, which cannot be set back to the same minute', () => {
    const settings = coworkerFrom({ ...raw, mute: { value: '2026-11-30 10:00:00', effective: '2026-11-30 10:00:00', source: 'own', active: true } });
    expect(settings && undoValues(settings, ['mute'])).toBeNull();
    const forever = coworkerFrom({ ...raw, mute: { value: '9999-12-31 00:00:00', effective: '9999-12-31 00:00:00', source: 'own', active: true } });
    expect(forever && undoValues(forever, ['mute'])).toEqual({ mute: 'until_on' });
  });

  it('reads why the Coworker stayed silent and whether the caller can switch it on', () => {
    expect(awayFrom({ message: 'Rizky switched it off', kaitech_chat_coworker_away: { channel_id: 41, reason: 'off', by: 'Rizky', can_turn_on: true } })).toEqual({ channelId: 41, reason: 'off', by: 'Rizky', canTurnOn: true, message: 'Rizky switched it off' });
    expect(awayFrom({ message: 'x' })).toBeNull();
    expect(awayFrom({ kaitech_chat_coworker_away: { channel_id: 41, reason: 'sleepy' } })).toBeNull();
  });
});

describe('media pages', () => {
  it('reads files and links of one page and keeps only web links', () => {
    const files = mediaPageFrom({ total: 812, items: [{ attachment_id: 9001, message_id: 77001, name: 'foto.jpg', mimetype: 'image/jpeg', file_size: 183220, date: '2026-11-29 10:01:00', author: { partner_id: 7, name: 'Sari' } }] });
    expect(files).toEqual({ total: 812, links: [], items: [{ attachmentId: 9001, messageId: 77001, name: 'foto.jpg', mimetype: 'image/jpeg', size: 183220, date: Date.UTC(2026, 10, 29, 10, 1), author: 'Sari', still: false }] });
    const links = mediaPageFrom({ total: 2, items: [{ message_id: 5, urls: ['https://lab0.kaitech.io/x', 'javascript:alert(1)'], date: '2026-10-01 00:00:00', author: null }, { message_id: 6, urls: ['ftp://x'] }] });
    expect(links.items).toEqual([]);
    expect(links.links).toEqual([{ messageId: 5, urls: ['https://lab0.kaitech.io/x'], date: Date.UTC(2026, 9, 1), author: null }]);
  });

  it('draws only pictures the phone can decode and videos the server drew a still for', () => {
    expect(drawable({ mimetype: 'image/jpeg', still: false, size: 183220 })).toBe(true);
    expect(drawable({ mimetype: 'image/heic', still: false, size: 183220 })).toBe(false);
    expect(drawable({ mimetype: 'video/mp4', still: false, size: 183220 })).toBe(false);
    expect(drawable({ mimetype: 'video/mp4', still: true, size: 183220 })).toBe(true);
  });

  it('shows the format mark, not the server placeholder, for a photo whose file is empty', () => {
    expect(drawable({ mimetype: 'image/jpeg', still: false, size: 0 })).toBe(false);
  });

  it('groups rows by month, newest first as the server sends them', () => {
    const rows = [{ date: Date.UTC(2026, 10, 29) }, { date: Date.UTC(2026, 10, 2) }, { date: Date.UTC(2026, 9, 30) }];
    expect(byMonth(rows).map((group) => [group.key, group.rows.length])).toEqual([['2026-11', 2], ['2026-10', 1]]);
  });

  it('reads the media counts of the summary', () => {
    expect(chatInfoFrom({ id: 1, type: 'chat', media_counts: { media: 4, docs: 1, links: 0, audio: 2 } })?.mediaCounts).toEqual({ media: 4, docs: 1, links: 0, audio: 2 });
  });
});

describe('kept chat info', () => {
  it('keeps the info of one account apart from another with the same channel id, and forgets it on sign-out', () => {
    const mine = chatInfoFrom({ id: 41, type: 'group', name: 'Tim Gudang' });
    if (!mine) throw new Error('payload');
    keepInfo('a', 41, mine, 1);
    expect(keptInfo('a', 41)?.info.name).toBe('Tim Gudang');
    expect(keptInfo('b', 41)).toBeUndefined();
    expect(keptInfo(null, 41)).toBeUndefined();
    forgetKeptInfo('a');
    expect(keptInfo('a', 41)).toBeUndefined();
  });
});

describe('chat link', () => {
  it('points at the conversation on the web without a double slash', () => {
    expect(chatLink('https://lab0.kaitech.io/', 41)).toBe('https://lab0.kaitech.io/odoo/discuss?active_id=discuss.channel_41');
  });
});
