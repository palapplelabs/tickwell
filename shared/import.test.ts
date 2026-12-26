import { expect, test } from 'vitest';
import { validators } from '../server/validate.ts';
import { convert, type Source, type SourceTask } from './import.ts';

const base: SourceTask = { id: 'A=', local_id: 'a', list_id: 'l1', title: 'T', note: null, completed: false, importance: 100, position: 50, created_at: '2020-01-01T10:00:00.000', recurrence: null };
const source: Source = {
  lists: [{ id: 'L1', local_id: 'l1', title: 'Home', position: 2 }, { id: 'L0', local_id: 'l0', title: 'Tasks', position: 1 }],
  tasks: [
    { ...base, due: '2026-05-01T00:00:00', reminder: '2020-01-02T03:00:00.0000000', myday: '2026-05-01', recurrence: { type: 'Weekly', interval: 2, days: ['Monday'] } },
    { ...base, id: 'B=', local_id: 'b', list_id: 'L0', completed: true, importance: 0, myday: '2026-05-01', postponed: '2026-05-01', recurrence: { type: 'Daily', interval: 1, days: [] } },
  ],
  steps: [{ task_id: 'a', title: 'two', completed: false, position: 2 }, { task_id: 'a', title: 'one', completed: true, position: 1 }],
};

test('converts lists, tasks and steps into valid records', () => {
  const { lists, tasks } = convert(source, new Date('2026-12-20T00:00:00Z'));
  expect(lists.map((l) => l.name)).toEqual(['Home']);
  const [open, done] = tasks;
  expect(open).toMatchObject({ listId: lists[0].id, important: true, dueDate: '2026-05-01', myDayDate: '2026-05-01', position: -50, reminderFired: true, createdAt: '2020-01-01T10:00:00.000Z', repeat: { unit: 'week', interval: 2, weekdays: [1] } });
  expect(open.steps.map((s) => s.title)).toEqual(['one', 'two']);
  expect(done).toMatchObject({ listId: 'inbox', repeat: null, myDayDate: null, important: false });
  expect(done.completedAt).not.toBeNull();
  for (const task of tasks) expect(validators.tasks(task)).toBe(true);
  for (const list of lists) expect(validators.lists(list)).toBe(true);
});

test('gives the same ids on a second run and refuses unknown repeat types', () => {
  const now = new Date();
  expect(convert(source, now).tasks[0].id).toBe(convert(source, now).tasks[0].id);
  const bad = { ...source, tasks: [{ ...base, recurrence: { type: 'Lunar', interval: 1, days: [] } }] };
  expect(() => convert(bad, now)).toThrow('Unknown repeat type');
});
