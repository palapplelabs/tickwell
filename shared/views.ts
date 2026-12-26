import { addDays, fromDay } from './dates.ts';
import { INBOX_ID } from './types.ts';
import type { Settings, Sort, Task, ViewPrefs } from './types.ts';

export function inMyDay(task: Task, today: string, settings: Settings): boolean {
  if (task.myDayDate === today) return true;
  return settings.dueTodayInMyDay && task.dueDate === today;
}

export function inView(task: Task, viewId: string, today: string, settings: Settings): boolean {
  switch (viewId) {
    case 'myday': return inMyDay(task, today, settings);
    case 'important': return task.important;
    case 'planned': return task.dueDate !== null;
    case 'all': return !task.completed;
    case 'completed': return task.completed;
    default: return task.listId === viewId;
  }
}

export function viewPrefs(settings: Settings, viewId: string): ViewPrefs {
  return settings.views[viewId] ?? { view: 'grid', sort: null, byCategory: false, theme: 'plain' };
}

const last = '\uffff';
const compare: Record<Sort['key'], (a: Task, b: Task) => number> = {
  importance: (a, b) => Number(b.important) - Number(a.important),
  due: (a, b) => (a.dueDate ?? last).localeCompare(b.dueDate ?? last),
  myday: (a, b) => (b.myDayDate ?? '').localeCompare(a.myDayDate ?? ''),
  alpha: (a, b) => a.title.localeCompare(b.title),
  created: (a, b) => b.createdAt.localeCompare(a.createdAt),
};

export function sortTasks(tasks: Task[], sort: Sort | null, starredToTop: boolean): Task[] {
  return [...tasks].sort((a, b) => {
    if (sort) return compare[sort.key](a, b) * (sort.desc ? -1 : 1) || a.position - b.position;
    return (starredToTop ? compare.importance(a, b) : 0) || a.position - b.position;
  });
}

export interface Section { key: string; label: string; tasks: Task[] }

export function plannedSections(tasks: Task[], today: string): Section[] {
  const tomorrow = addDays(today, 1);
  const weekEnd = addDays(today, 6);
  const short = (day: string) => fromDay(day).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const buckets: [string, string, (due: string) => boolean][] = [
    ['earlier', 'Earlier', (d) => d < today],
    ['today', 'Today', (d) => d === today],
    ['tomorrow', 'Tomorrow', (d) => d === tomorrow],
    ['week', `${short(addDays(today, 2))} to ${short(weekEnd)}`, (d) => d > tomorrow && d <= weekEnd],
    ['later', 'Later', (d) => d > weekEnd],
  ];
  return buckets.map(([key, label, test]) => ({
    key, label, tasks: sortTasks(tasks.filter((t) => t.dueDate && test(t.dueDate)), { key: 'due', desc: false }, false),
  }));
}

export function categorySections(tasks: Task[]): Section[] {
  const names = [...new Set(tasks.flatMap((t) => t.categories))].sort();
  const sections = names.map((name) => ({ key: name, label: `${name} category`, tasks: tasks.filter((t) => t.categories.includes(name)) }));
  const none = tasks.filter((t) => t.categories.length === 0);
  return none.length ? [...sections, { key: 'none', label: 'No category', tasks: none }] : sections;
}

export function searchTasks(tasks: Task[], query: string): Task[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  return tasks.filter((t) =>
    [t.title, t.note, ...t.steps.map((s) => s.title), ...t.categories].some((v) => v.toLowerCase().includes(needle)));
}

export function suggestions(tasks: Task[], today: string, settings: Settings): { earlier: Task[]; upcoming: Task[]; recent: Task[] } {
  const open = tasks.filter((t) => !t.completed && !inMyDay(t, today, settings));
  const byDue = sortTasks(open.filter((t) => t.dueDate), { key: 'due', desc: false }, false);
  return {
    earlier: byDue.filter((t) => t.dueDate! < today).reverse(),
    upcoming: byDue.filter((t) => t.dueDate! >= today),
    recent: sortTasks(open.filter((t) => !t.dueDate), { key: 'created', desc: false }, false),
  };
}

/** The list a task added from this view should be saved in. */
export function targetList(viewId: string): string {
  return ['myday', 'important', 'planned', 'all', 'completed'].includes(viewId) ? INBOX_ID : viewId;
}
