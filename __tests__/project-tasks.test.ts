import type { Account } from '../src/auth/oauth';
import {
  byTaskDue,
  createTask,
  dueOfTask,
  finish,
  lateDomain,
  lateTasks,
  moveTo,
  reopen,
  serverMoment,
  stages,
  task,
  taskFrom,
  tasks,
  whoseDomain,
  type ProjectTask,
} from '../src/features/tasks/project';

const mockCalls: { model: string; method: string; args: unknown[]; kwargs: Record<string, unknown> }[] = [];
const mockAnswers: unknown[] = [];

jest.mock('../src/api/odoo', () => ({
  rpc: (_account: unknown, model: string, method: string, args: unknown[] = [], kwargs: Record<string, unknown> = {}) => {
    mockCalls.push({ model, method, args, kwargs });
    const answer = mockAnswers.shift();
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
  },
  route: jest.fn(),
  serverLanguage: () => 'id_ID',
}));

const account = { id: 'a', origin: 'https://lab0.test', db: 'lab0', userId: 887, partnerId: 7, deviceId: 1, name: 'Rizky', login: 'rizky', signedInAt: 0 } as Account;
const open = [['state', 'not in', ['1_done', '1_canceled']], '|', ['stage_id', '=', false], ['stage_id.fold', '=', false]];

const raw = (over: Record<string, unknown> = {}) => ({
  id: 4026,
  name: 'Analyse run',
  project_id: { id: 4, display_name: 'IT Internal' },
  stage_id: { id: 9, display_name: 'To Do' },
  user_ids: [{ id: 887, display_name: 'Rizky' }],
  date_deadline: false,
  my_activity_date_deadline: false,
  priority: '0',
  state: '01_in_progress',
  ...over,
});

const at = (over: Partial<ProjectTask>) => ({ ...(taskFrom(raw()) as ProjectTask), ...over });

beforeEach(() => {
  mockCalls.length = 0;
  mockAnswers.length = 0;
});

describe('which tasks each segment reads', () => {
  it('Mine is open tasks assigned to me; open means not done or cancelled and not in a folded stage, since lab0 closes by stage', () => {
    expect(whoseDomain('mine', 887)).toEqual([['user_ids', 'in', [887]], ...open]);
  });

  it('I follow and I assigned leave out my own tasks so Mine does not repeat them', () => {
    expect(whoseDomain('followed', 887)).toEqual([['message_is_follower', '=', true], ['user_ids', 'not in', [887]], ...open]);
    expect(whoseDomain('assigned', 887)).toEqual([['create_uid', '=', 887], ['user_ids', 'not in', [887]], ...open]);
  });

  it('reads one page of 30 at the asked offset, nearest due first, and keeps the total for the next page', async () => {
    mockAnswers.push({ length: 82, records: [raw(), { name: 'no id' }] });
    const page = await tasks(account, 'mine', 30);
    expect(mockCalls[0]).toMatchObject({ model: 'project.task', method: 'web_search_read', kwargs: { domain: whoseDomain('mine', 887), offset: 30, limit: 30, order: 'date_deadline asc, priority desc, id desc' } });
    expect(page.total).toBe(82);
    expect(page.rows).toEqual([
      { id: 4026, name: 'Analyse run', projectId: 4, projectName: 'IT Internal', stageId: 9, stageName: 'To Do', userIds: [887], userNames: ['Rizky'], deadline: '', reminder: '', priority: 0, state: '01_in_progress' },
    ]);
  });

  it('reads a private to-do with no project or stage without breaking', () => {
    expect(taskFrom(raw({ project_id: false, stage_id: false, user_ids: [], priority: '3' }))).toMatchObject({ projectId: null, projectName: '', stageId: null, userNames: [], priority: 3 });
  });

  it('passes a refusal through instead of an empty list', async () => {
    mockAnswers.push(Object.assign(new Error('forbidden'), { code: 'forbidden' }));
    await expect(tasks(account, 'mine')).rejects.toThrow('forbidden');
  });
});

describe('due groups', () => {
  const now = new Date(2026, 11, 14, 10, 0);

  it('a date-only deadline stays due until the end of that day, a timed one until its minute', () => {
    expect(dueOfTask(at({ deadline: '2026-12-14 00:00:00' }), now)).toBe('today');
    expect(dueOfTask(at({ deadline: '2026-12-13' }), now)).toBe('overdue');
    expect(dueOfTask(at({ deadline: serverMoment(new Date(now.getTime() - 3_600_000)) }), now)).toBe('overdue');
    expect(dueOfTask(at({ deadline: serverMoment(new Date(now.getTime() + 3_600_000)) }), now)).toBe('today');
    expect(dueOfTask(at({ deadline: '2026-12-20 00:00:00' }), now)).toBe('planned');
  });

  it('a task without its own deadline takes the date of my reminder on it, else has no due date', () => {
    expect(dueOfTask(at({ reminder: '2026-12-13' }), now)).toBe('overdue');
    expect(dueOfTask(at({ deadline: '2026-12-20', reminder: '2026-12-13' }), now)).toBe('planned');
    expect(dueOfTask(at({}), now)).toBe('none');
  });

  it('orders the groups Late, Today, Planned, No due date and drops empty ones', () => {
    const sections = byTaskDue([at({ id: 1 }), at({ id: 2, deadline: '2026-12-20' }), at({ id: 3, deadline: '2026-12-01' }), at({ id: 4, deadline: '2026-12-19' })], now);
    expect(sections.map((section) => [section.key, section.data.map((row) => row.id)])).toEqual([
      ['overdue', [3]],
      ['planned', [4, 2]],
      ['none', [1]],
    ]);
    expect(byTaskDue([], now)).toEqual([]);
  });

  it('counts late tasks for the badge with the same rule as the list', async () => {
    mockAnswers.push(2);
    expect(await lateTasks(account, now)).toBe(2);
    expect(mockCalls[0]).toMatchObject({ model: 'project.task', method: 'search_count', args: [[...whoseDomain('mine', 887), ...lateDomain(now)]] });
    const moment = now.toISOString().slice(0, 19).replace('T', ' ');
    expect(lateDomain(now)).toEqual([
      '|',
      '|',
      ['date_deadline', '<', '2026-12-14 00:00:00'],
      '&',
      ['date_deadline', '<', moment],
      ['date_deadline', '!=', '2026-12-14 00:00:00'],
      '&',
      ['date_deadline', '=', false],
      ['my_activity_date_deadline', '<', '2026-12-14'],
    ]);
  });
});

describe('detail and changes', () => {
  it('reads one task with its description as plain text, and says not found when it is gone', async () => {
    mockAnswers.push([raw({ description: '<p>Check &amp; fix</p>', personal_stage_type_id: { id: 6199, display_name: 'Inbox' }, create_uid: { id: 2, display_name: 'Admin' } })]);
    expect(await task(account, 4026)).toMatchObject({ description: 'Check & fix', personalStageId: 6199, personalStageName: 'Inbox', createdBy: 'Admin' });
    expect(mockCalls[0]).toMatchObject({ model: 'project.task', method: 'web_read', args: [[4026]] });
    mockAnswers.push([]);
    await expect(task(account, 1)).rejects.toMatchObject({ code: 'not_found' });
  });

  it('offers the project stages for a project task and my personal stages for a private one, and writes the matching field', async () => {
    mockAnswers.push([{ id: 9, name: 'To Do', fold: false }, { id: 13, name: 'Done', fold: true }], [{ id: 6199, name: 'Inbox' }], true, true);
    expect(await stages(account, { projectId: 4 })).toEqual([
      { id: 9, name: 'To Do', fold: false },
      { id: 13, name: 'Done', fold: true },
    ]);
    expect(mockCalls[0]).toMatchObject({ model: 'project.task.type', args: [[['project_ids', 'in', [4]]]] });
    await stages(account, { projectId: null });
    expect(mockCalls[1].args).toEqual([[['user_id', '=', 887]]]);
    await moveTo(account, { id: 4026, projectId: 4 }, 13);
    await moveTo(account, { id: 77, projectId: null }, 6204);
    expect(mockCalls[2]).toMatchObject({ method: 'write', args: [[4026], { stage_id: 13 }] });
    expect(mockCalls[3]).toMatchObject({ method: 'write', args: [[77], { personal_stage_type_id: 6204 }] });
  });

  it('marks done and reopens through the task state, as Odoo does', async () => {
    mockAnswers.push(true, true);
    await finish(account, 5);
    await reopen(account, 5);
    expect(mockCalls.map((call) => call.args)).toEqual([
      [[5], { state: '1_done' }],
      [[5], { state: '01_in_progress' }],
    ]);
  });
});

describe('new task', () => {
  it('without a project, for myself, goes through the To-Do wizard so the private task gets its reminder', async () => {
    mockAnswers.push(31, { type: 'ir.actions.client' });
    expect(await createTask(account, { name: ' Weekly report ', projectId: null, userId: 887, deadline: '2026-12-15', priority: 0, note: 'line' })).toBeNull();
    expect(mockCalls[0]).toMatchObject({ model: 'mail.activity.todo.create', method: 'create', args: [{ summary: 'Weekly report', note: '<p>line</p>', date_deadline: '2026-12-15' }] });
    expect(mockCalls[1]).toMatchObject({ model: 'mail.activity.todo.create', method: 'create_todo_activity', args: [[31]] });
  });

  it('in a project creates the task there with its assignee, due date and urgency', async () => {
    mockAnswers.push(900);
    expect(await createTask(account, { name: 'Recount', projectId: 4, userId: 12, deadline: '2026-12-16', priority: 2, note: '' })).toBe(900);
    expect(mockCalls[0]).toMatchObject({
      model: 'project.task',
      method: 'create',
      args: [{ name: 'Recount', project_id: 4, user_ids: [[6, 0, [12]]], date_deadline: '2026-12-16', priority: '2', description: false }],
    });
  });
});
