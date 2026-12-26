import { addDays, addMonths, fromDay } from './dates.ts';
import type { Repeat, Task } from './types.ts';

export const WEEKDAYS: Repeat = { unit: 'week', interval: 1, weekdays: [1, 2, 3, 4, 5] };

/** The first occurrence strictly after `day`. */
export function nextDate(day: string, repeat: Repeat): string {
  const { unit, interval, weekdays } = repeat;
  if (unit === 'day') return addDays(day, interval);
  if (unit === 'week') {
    if (weekdays.length === 0) return addDays(day, 7 * interval);
    const current = fromDay(day).getDay();
    const later = [...weekdays].sort((a, b) => a - b).find((w) => w > current);
    if (later !== undefined) return addDays(day, later - current);
    return addDays(day, 7 * interval - current + Math.min(...weekdays));
  }
  const moved = addMonths(day, unit === 'month' ? interval : 12 * interval);
  // A series clamped by a short month returns to its original day afterwards.
  const current = fromDay(day).getDate();
  const clamped = fromDay(addDays(day, 1)).getDate() === 1;
  const anchorDay = clamped && repeat.anchor && repeat.anchor > current ? repeat.anchor : current;
  const last = fromDay(addDays(addMonths(`${moved.slice(0, 7)}-01`, 1), -1)).getDate();
  return `${moved.slice(0, 8)}${String(Math.min(anchorDay, last)).padStart(2, '0')}`;
}

function shiftReminder(reminderAt: string, fromDue: string, toDue: string): string {
  const days = Math.round((fromDay(toDue).getTime() - fromDay(fromDue).getTime()) / 86_400_000);
  const date = new Date(reminderAt);
  date.setDate(date.getDate() + days);
  return date.toISOString();
}

export function moveDue(task: Task, dueDate: string): Task {
  const reminderAt = task.reminderAt && task.dueDate
    ? shiftReminder(task.reminderAt, task.dueDate, dueDate) : task.reminderAt;
  return { ...task, dueDate, reminderAt, reminderFired: false };
}

function withAnchor(repeat: Repeat, due: string): Repeat {
  return { ...repeat, anchor: Math.max(repeat.anchor ?? 0, fromDay(due).getDate()) };
}

/** The follow-on task created when a recurring task is completed. */
export function nextOccurrence(task: Task, today: string, id: string, now: string): Task | null {
  if (!task.repeat) return null;
  const from = task.dueDate ?? today;
  const due = nextDate(from, task.repeat);
  return {
    ...moveDue({ ...task, dueDate: from }, due),
    repeat: withAnchor(task.repeat, from),
    id, createdAt: now, completed: false, completedAt: null, myDayDate: null, spawnedId: null,
    steps: task.steps.map((s) => ({ ...s, completed: false })), files: [],
  };
}

/** Advances a missed recurring task to its first occurrence on or after today. */
export function skipToCurrent(task: Task, today: string): Task {
  if (!task.repeat || !task.dueDate) return task;
  const repeat = withAnchor(task.repeat, task.dueDate);
  let due = task.dueDate;
  while (due < today) due = nextDate(due, repeat);
  return due === task.dueDate ? task : { ...moveDue(task, due), repeat };
}
