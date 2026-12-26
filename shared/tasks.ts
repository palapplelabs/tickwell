import { nextOccurrence } from './repeat.ts';
import type { Task } from './types.ts';

export function newTask(input: Partial<Task> & { id: string; listId: string; title: string; createdAt: string }): Task {
  return {
    note: '', completed: false, completedAt: null, important: false, myDayDate: null, dueDate: null,
    reminderAt: null, reminderFired: false, repeat: null, categories: [], steps: [], files: [],
    position: 0, spawnedId: null, ...input,
  };
}

/** Returns every task that has to be saved when completion is toggled. */
export function toggleComplete(task: Task, today: string, now: string, id: string, exists: (id: string) => boolean): Task[] {
  if (task.completed) return [{ ...task, completed: false, completedAt: null }];
  const done = { ...task, completed: true, completedAt: now };
  // Re-completing must not create a second copy of the next occurrence.
  if (task.spawnedId && exists(task.spawnedId)) return [done];
  const next = nextOccurrence(task, today, id, now);
  return next ? [{ ...done, spawnedId: next.id }, next] : [done];
}
