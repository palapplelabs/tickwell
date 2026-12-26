import { createHash } from 'node:crypto';
import { htmlToText } from './html.ts';
import { newTask } from './tasks.ts';
import { INBOX_ID, type List, type Repeat, type RepeatUnit, type Task } from './types.ts';

export interface SourceTask {
  id: string; local_id: string; list_id: string; title: string; note: string | null; completed: boolean;
  completed_at?: string | null; created_at?: string | null; due?: string | null; myday?: string | null; postponed?: string | null;
  importance: number; reminder?: string | null; position: number;
  recurrence: { type: string; interval: number; days: string[] } | null;
}
export interface Source {
  lists: { id: string; local_id: string; title: string; position: number }[];
  tasks: SourceTask[];
  steps: { task_id: string; title: string; completed: boolean; position: number }[];
}

/** The same source record always gets the same id, so importing twice does not duplicate. */
const stableId = (sourceId: string) => createHash('sha256').update(sourceId).digest('hex').slice(0, 32);

/** Source timestamps are UTC but carry no zone suffix. */
const utc = (value: string) => new Date(/(Z|[+-]\d\d:\d\d)$/.test(value) ? value : `${value}Z`).toISOString();

const UNITS: Record<string, RepeatUnit> = { daily: 'day', weekly: 'week', absolutemonthly: 'month', relativemonthly: 'month', absoluteyearly: 'year', relativeyearly: 'year' };
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

function toRepeat(source: SourceTask['recurrence']): Repeat | null {
  if (!source) return null;
  const unit = UNITS[source.type.toLowerCase()];
  if (!unit) throw new Error(`Unknown repeat type: ${source.type}`);
  const weekdays = unit === 'week' ? source.days.map((d) => DAYS.indexOf(d.toLowerCase())).filter((d) => d >= 0) : [];
  return { unit, interval: source.interval || 1, weekdays };
}

export function convert(source: Source, now: Date): { lists: List[]; tasks: Task[] } {
  const listIds = new Map<string, string>();
  const lists: List[] = [];
  for (const list of [...source.lists].sort((a, b) => a.position - b.position)) {
    const id = list.title === 'Tasks' ? INBOX_ID : stableId(list.id || list.local_id);
    if (id !== INBOX_ID) lists.push({ id, name: list.title, groupId: null, position: lists.length + 1 });
    for (const key of [list.id, list.local_id]) if (key) listIds.set(key, id);
  }

  const tasks = source.tasks.map((t) => {
    const steps = source.steps
      .filter((s) => s.task_id && (s.task_id === t.id || s.task_id === t.local_id))
      .sort((a, b) => a.position - b.position)
      .map((s, i) => ({ id: stableId(`${t.id}/step/${i}`), title: s.title, completed: s.completed }));
    const reminderAt = t.reminder ? utc(t.reminder) : null;
    const myDay = t.myday?.slice(0, 10) ?? null;
    return newTask({
      id: stableId(t.id || t.local_id),
      listId: listIds.get(t.list_id) ?? INBOX_ID,
      title: t.title,
      note: htmlToText(t.note ?? ''),
      completed: t.completed,
      completedAt: t.completed ? utc(t.completed_at ?? t.created_at ?? now.toISOString()) : null,
      createdAt: utc(t.created_at ?? now.toISOString()),
      important: t.importance > 0,
      dueDate: t.due?.slice(0, 10) ?? null,
      myDayDate: myDay && !(t.postponed && t.postponed.slice(0, 10) >= myDay) ? myDay : null,
      reminderAt,
      // Past reminders must not all fire at once after the import.
      reminderFired: reminderAt !== null && Date.parse(reminderAt) <= now.getTime(),
      // Finished occurrences do not repeat again.
      repeat: t.completed ? null : toRepeat(t.recurrence),
      steps,
      // The source shows the highest position first; this app shows the lowest first.
      position: -t.position,
    });
  });
  return { lists, tasks };
}
