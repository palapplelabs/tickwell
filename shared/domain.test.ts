import { describe, expect, test } from 'vitest';
import { addDays, addMonths, formatDay, nextMonday, toDay } from './dates.ts';
import { nextDate, nextOccurrence, skipToCurrent, WEEKDAYS } from './repeat.ts';
import { newTask, toggleComplete } from './tasks.ts';
import { DEFAULT_SETTINGS, type Task } from './types.ts';
import { categorySections, inView, plannedSections, searchTasks, sortTasks, suggestions, targetList, viewPrefs } from './views.ts';

const TODAY = '2026-12-20';
const task = (over: Partial<Task> = {}) => newTask({ id: 'a', listId: 'l', title: 'T', createdAt: '2026-01-01T00:00:00Z', ...over });

describe('dates', () => {
  test('adds days and months across year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(nextMonday(TODAY)).toBe('2026-12-21');
    expect(nextMonday('2026-12-21')).toBe('2026-12-28');
    expect(toDay(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
  test('names nearby days and shows the year when it differs', () => {
    expect(formatDay(TODAY, TODAY)).toBe('Today');
    expect(formatDay('2026-12-21', TODAY)).toBe('Tomorrow');
    expect(formatDay('2026-12-19', TODAY)).toBe('Yesterday');
    expect(formatDay('2027-03-01', TODAY)).toContain('2027');
  });
});

describe('repeat', () => {
  test('computes the next date for each unit', () => {
    expect(nextDate(TODAY, { unit: 'day', interval: 3, weekdays: [] })).toBe('2026-12-23');
    expect(nextDate(TODAY, { unit: 'week', interval: 2, weekdays: [] })).toBe('2027-01-03');
    expect(nextDate('2026-12-18', WEEKDAYS)).toBe('2026-12-21');
    expect(nextDate('2026-12-21', WEEKDAYS)).toBe('2026-12-22');
    expect(nextDate('2028-02-29', { unit: 'year', interval: 1, weekdays: [] })).toBe('2029-02-28');
  });
  test('creates a fresh next occurrence and moves the reminder with it', () => {
    const source = task({ dueDate: TODAY, reminderAt: new Date(2026, 11, 20, 9).toISOString(), repeat: { unit: 'week', interval: 1, weekdays: [] }, steps: [{ id: 's', title: 'x', completed: true }] });
    const next = nextOccurrence(source, TODAY, 'b', 'now')!;
    expect(next.dueDate).toBe('2026-12-27');
    expect(new Date(next.reminderAt!).getDate()).toBe(27);
    expect(next.steps[0].completed).toBe(false);
    expect(nextOccurrence(task(), TODAY, 'b', 'now')).toBeNull();
  });
  test('skips missed occurrences and keeps the month-end day', () => {
    const missed = task({ dueDate: '2026-01-31', repeat: { unit: 'month', interval: 1, weekdays: [] } });
    expect(skipToCurrent(missed, '2026-03-15').dueDate).toBe('2026-03-31');
    expect(skipToCurrent(task(), TODAY).dueDate).toBeNull();
  });
});

describe('month-end series', () => {
  test('returns to the original day after a short month', () => {
    const jan = task({ dueDate: '2026-01-31', repeat: { unit: 'month', interval: 1, weekdays: [] } });
    const feb = nextOccurrence(jan, TODAY, 'b', 'now')!;
    const mar = nextOccurrence(feb, TODAY, 'c', 'now')!;
    expect([feb.dueDate, mar.dueDate]).toEqual(['2026-02-28', '2026-03-31']);
  });
  test('leaves a manually chosen mid-month date alone', () => {
    expect(nextDate('2026-03-15', { unit: 'month', interval: 1, weekdays: [], anchor: 31 })).toBe('2026-04-15');
  });
});

describe('completion', () => {
  test('spawns one next occurrence, even when completed twice', () => {
    const source = task({ dueDate: TODAY, repeat: { unit: 'day', interval: 1, weekdays: [] } });
    const [done, next] = toggleComplete(source, TODAY, 'now', 'b', () => false);
    expect(done).toMatchObject({ completed: true, spawnedId: 'b' });
    expect(next.completed).toBe(false);
    const [undone] = toggleComplete(done, TODAY, 'now', 'c', () => true);
    expect(toggleComplete(undone, TODAY, 'now', 'c', () => true)).toHaveLength(1);
  });
});

describe('views', () => {
  const tasks = [
    task({ id: '1', title: 'b', dueDate: '2026-12-01', position: 2 }),
    task({ id: '2', title: 'a', dueDate: TODAY, important: true, position: 3, categories: ['Red'] }),
    task({ id: '3', title: 'c', position: 1, note: 'bank', completed: true }),
    task({ id: '4', title: 'd', dueDate: '2027-02-01', position: 4 }),
  ];
  const ids = (list: Task[]) => list.map((t) => t.id);
  test('filters smart lists', () => {
    const pick = (view: string) => ids(tasks.filter((t) => inView(t, view, TODAY, DEFAULT_SETTINGS)));
    expect(pick('myday')).toEqual(['2']);
    expect(pick('important')).toEqual(['2']);
    expect(pick('planned')).toEqual(['1', '2', '4']);
    expect(pick('all')).toEqual(['1', '2', '4']);
    expect(pick('completed')).toEqual(['3']);
    expect(pick('l')).toHaveLength(4);
    expect(targetList('planned')).toBe('inbox');
    expect(targetList('l')).toBe('l');
    expect(viewPrefs(DEFAULT_SETTINGS, 'l').view).toBe('grid');
  });
  test('sorts by position with starred first, or by the chosen key', () => {
    expect(ids(sortTasks(tasks, null, true))).toEqual(['2', '3', '1', '4']);
    expect(ids(sortTasks(tasks, { key: 'alpha', desc: false }, true))).toEqual(['2', '1', '3', '4']);
    expect(ids(sortTasks(tasks, { key: 'due', desc: true }, false))[0]).toBe('3');
  });
  test('groups, searches and suggests', () => {
    expect(plannedSections(tasks, TODAY).map((s) => s.tasks.length)).toEqual([1, 1, 0, 0, 1]);
    expect(categorySections(tasks).map((s) => s.key)).toEqual(['Red', 'none']);
    expect(ids(searchTasks(tasks, 'BANK'))).toEqual(['3']);
    expect(searchTasks(tasks, ' ')).toEqual([]);
    const s = suggestions(tasks, TODAY, DEFAULT_SETTINGS);
    expect([ids(s.earlier), ids(s.upcoming), ids(s.recent)]).toEqual([['1'], ['4'], []]);
  });
});

describe('record validation', () => {
  test('accepts good lists and groups and rejects bad fields', async () => {
    const { validators, isSettings } = await import('../server/validate.ts');
    expect(validators.lists({ id: 'l', name: 'n', groupId: null, position: 1 })).toBe(true);
    expect(validators.groups({ id: 'g', name: 'n', position: 1, collapsed: false })).toBe(true);
    expect(validators.lists({ id: '../x', name: 'n', groupId: null, position: 1 })).toBe(false);
    const full = task({ files: [{ id: 'f', name: 'n', size: 1 }], steps: [{ id: 's', title: 't', completed: false }], repeat: { unit: 'month', interval: 1, weekdays: [1], anchor: 31 }, myDayDate: TODAY, createdAt: '2026-01-01T00:00:00Z' });
    expect(validators.tasks(full)).toBe(true);
    expect(validators.tasks({ ...full, repeat: { ...full.repeat!, anchor: 40 } })).toBe(false);
    expect(validators.tasks({ ...full, extra: 1 })).toBe(false);
    expect(isSettings(null, DEFAULT_SETTINGS)).toBe(false);
  });
});
