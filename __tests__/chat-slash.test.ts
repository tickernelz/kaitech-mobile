import { noFeatures, type ChatFeatures } from '../src/features/chat/features';
import { slashCommands, slashKeys, slashMatches, slashQuery, taskTarget } from '../src/features/chat/slash';
import type { Message } from '../src/features/chat/types';

const features = (extra: Partial<ChatFeatures> = {}): ChatFeatures => ({ ...noFeatures, ...extra });
const base = { features: features(), team: false, editing: false, urgent: false, hasTaskTarget: false };

function message(id: number, extra: Partial<Message> = {}): Message {
  return { id, channelId: 1, authorId: 2, author: 'Budi', body: '<p>halo</p>', date: id, type: 'comment', attachments: [], parentId: null, reactions: [], ...extra };
}

describe('slash query', () => {
  it.each([
    ['/', ''],
    ['/ta', 'ta'],
    ['/TASK', 'task'],
  ])('reads %j as the command being typed', (text, query) => {
    expect(slashQuery(text)).toBe(query);
  });

  it.each(['', 'halo /task', ' /task', '/task laporan', `/${'x'.repeat(25)}`])('ignores %j', (text) => {
    expect(slashQuery(text)).toBeNull();
  });
});

describe('slash commands on offer', () => {
  it('offers poll and location to everyone and nothing while editing', () => {
    expect(slashKeys(base)).toEqual(['poll', 'location']);
    expect(slashKeys({ ...base, team: true, editing: true })).toEqual([]);
  });

  it('offers the task command only with a message to hang it on and the server switch on', () => {
    const on = features({ on: ['task_from_message'], canMakeTask: true });
    expect(slashKeys({ ...base, features: on, hasTaskTarget: true })[0]).toBe('task');
    expect(slashKeys({ ...base, features: on, hasTaskTarget: false })).not.toContain('task');
    expect(slashKeys({ ...base, features: features({ on: ['task_from_message'], canMakeTask: false }), hasTaskTarget: true })).not.toContain('task');
    expect(slashKeys({ ...base, features: features({ canMakeTask: true }), hasTaskTarget: true })).not.toContain('task');
  });

  it('offers urgent to the team while a quota remains and not twice', () => {
    const urgent = (urgentLeft: number | null) => features({ on: ['urgent'], urgentLeft });
    expect(slashKeys({ ...base, team: true, features: urgent(2) })).toEqual(['poll', 'location', 'urgent', 'quick']);
    expect(slashKeys({ ...base, team: true, features: urgent(null) })).toContain('urgent');
    expect(slashKeys({ ...base, team: true, features: urgent(0) })).not.toContain('urgent');
    expect(slashKeys({ ...base, team: true, features: urgent(2), urgent: true })).not.toContain('urgent');
    expect(slashKeys({ ...base, team: false, features: urgent(2) })).toEqual(['poll', 'location']);
  });
});

describe('slash matching', () => {
  const labels: Record<string, string> = { task: 'Buat tugas dari sini', poll: 'Buat polling', location: 'Kirim lokasi' };
  const commands = slashCommands(['task', 'poll', 'location'], (key) => labels[key]);

  it('matches the command or any word of its label', () => {
    expect(slashMatches(commands, '').map((item) => item.command)).toEqual(['/task', '/poll', '/location']);
    expect(slashMatches(commands, 'po').map((item) => item.key)).toEqual(['poll']);
    expect(slashMatches(commands, 'lok').map((item) => item.key)).toEqual(['location']);
    expect(slashMatches(commands, 'buat').map((item) => item.key)).toEqual(['task', 'poll']);
    expect(slashMatches(commands, 'zzz')).toEqual([]);
  });
});

describe('task target', () => {
  it('picks the newest message that a task can come from', () => {
    expect(taskTarget([])).toBeNull();
    expect(taskTarget([message(1), message(2, { type: 'notification' })])?.id).toBe(1);
    expect(taskTarget([message(1), message(2, { body: '' })])?.id).toBe(1);
    expect(taskTarget([message(1), message(3)])?.id).toBe(3);
  });
});
