import type { Change } from '../server/db.ts';
import { addDays } from '../shared/dates.ts';
import { nextDate } from '../shared/repeat.ts';
import { newTask, toggleComplete } from '../shared/tasks.ts';
import { INBOX_ID, type List, type Task } from '../shared/types.ts';
import { targetList } from '../shared/views.ts';
import { deleteFile } from './api.ts';
import type { Ask } from './overlay.tsx';
import { chime } from './sound.ts';
import { drop, put, type useStore } from './store.ts';

export const uid = () => crypto.randomUUID();
const now = () => new Date().toISOString();

export function createActions(store: ReturnType<typeof useStore>, today: string, ask: (a: Ask) => void) {
  const state = () => store.current.current!;
  const save = (tasks: Task[]) => store.commit(tasks.map((t) => put('tasks', t)));
  const positions = () => state().tasks.map((t) => t.position);
  const topPosition = () => (state().settings.addOnTop ? Math.min(0, ...positions()) - 1 : Math.max(0, ...positions()) + 1);
  const confirmThen = (title: string, body: string, run: () => void) =>
    state().settings.confirmDelete ? ask({ title, body, confirm: 'Delete', danger: true, onConfirm: run }) : run();

  /** Removes attachment data that no remaining task refers to. */
  const purge = (removed: Task[]) => {
    const kept = new Set(state().tasks.flatMap((t) => t.files.map((f) => f.id)));
    removed.flatMap((t) => t.files).filter((f) => !kept.has(f.id))
      .forEach((f) => deleteFile(f.id).catch(() => store.setError(`Could not remove the file "${f.name}"`)));
  };

  const add = (viewId: string, title: string, extra: Partial<Task> = {}) => {
    const defaults: Partial<Task> =
      viewId === 'myday' ? { myDayDate: today } : viewId === 'important' ? { important: true }
      : viewId === 'planned' ? { dueDate: today } : {};
    const task = newTask({ ...defaults, ...extra, id: uid(), listId: targetList(viewId), title, createdAt: now(), position: topPosition() });
    // A repeating task needs a date to repeat from.
    if (task.repeat && !task.dueDate) {
      const { weekdays } = task.repeat;
      task.dueDate = weekdays.length ? nextDate(addDays(today, -1), task.repeat) : today;
    }
    save([task]);
  };

  const patch = (ids: string[], change: Partial<Task>) =>
    save(state().tasks.filter((t) => ids.includes(t.id)).map((t) => ({ ...t, ...change })));

  const complete = (ids: string[], completed?: boolean) => {
    const all = state().tasks;
    const targets = all.filter((t) => ids.includes(t.id));
    const value = completed ?? !targets.every((t) => t.completed);
    const changed = targets.filter((t) => t.completed !== value)
      .flatMap((t) => toggleComplete(t, today, now(), uid(), (id) => all.some((x) => x.id === id)));
    if (value && changed.length && state().settings.sound) chime();
    save(changed);
  };

  const remove = (ids: string[]) => {
    const targets = state().tasks.filter((t) => ids.includes(t.id));
    if (!targets.length) return;
    const what = targets.length === 1 ? `"${targets[0].title}"` : `${targets.length} tasks`;
    confirmThen(`Delete ${what}?`, 'This cannot be undone.', () => {
      store.commit(targets.map((t) => drop('tasks', t.id)));
      purge(targets);
    });
  };

  const copyTo = (ids: string[], listId: string) => {
    const sources = state().tasks.filter((t) => ids.includes(t.id)).sort((a, b) => a.position - b.position);
    const first = state().settings.addOnTop ? Math.min(0, ...positions()) - sources.length : topPosition();
    save(sources.map((t, i) => ({ ...t, id: uid(), listId, createdAt: now(), position: first + i, spawnedId: null })));
  };

  const reorder = (draggedId: string, targetId: string, visible: Task[]) => {
    const order = visible.map((t) => t.id);
    if (draggedId === targetId || !order.includes(draggedId)) return;
    const next = order.filter((id) => id !== draggedId);
    next.splice(order.indexOf(targetId), 0, draggedId);
    const slots = visible.map((t) => t.position).sort((a, b) => a - b);
    save(next.map((id, i) => ({ ...visible.find((t) => t.id === id)!, position: slots[i] })));
  };

  const endPosition = (items: { position: number }[]) => Math.max(0, ...items.map((i) => i.position)) + 1;

  const addList = (name: string, groupId: string | null = null): string => {
    const list: List = { id: uid(), name, groupId, position: endPosition(state().lists) };
    store.commit([put('lists', list)]);
    return list.id;
  };

  const duplicateList = (list: List) => {
    const id = addList(`${list.name} (copy)`, list.groupId);
    copyTo(state().tasks.filter((t) => t.listId === list.id).map((t) => t.id), id);
    return id;
  };

  const deleteList = (list: List, after: () => void) =>
    confirmThen(`Delete "${list.name}"?`, 'The list and all its tasks will be deleted for good.', () => {
      const targets = state().tasks.filter((t) => t.listId === list.id);
      store.commit([drop('lists', list.id), ...targets.map((t) => drop('tasks', t.id))]);
      purge(targets);
      after();
    });

  const moveList = (listId: string, step: -1 | 1) => {
    const list = state().lists.find((l) => l.id === listId)!;
    const siblings = state().lists.filter((l) => l.groupId === list.groupId).sort((a, b) => a.position - b.position);
    const other = siblings[siblings.findIndex((l) => l.id === listId) + step];
    if (other) store.commit([put('lists', { ...list, position: other.position }), put('lists', { ...other, position: list.position })]);
  };

  const moveGroup = (groupId: string, step: -1 | 1) => {
    const groups = [...state().groups].sort((a, b) => a.position - b.position);
    const index = groups.findIndex((g) => g.id === groupId);
    const other = groups[index + step];
    if (other) store.commit([put('groups', { ...groups[index], position: other.position }), put('groups', { ...other, position: groups[index].position })]);
  };

  const addGroup = (name: string) => store.commit([put('groups', { id: uid(), name, collapsed: false, position: endPosition(state().groups) })]);

  const ungroup = (groupId: string) => {
    const changes: Change[] = state().lists.filter((l) => l.groupId === groupId).map((l) => put('lists', { ...l, groupId: null }));
    store.commit([...changes, drop('groups', groupId)]);
  };

  const listName = (id: string) => (id === INBOX_ID ? 'Tasks' : state().lists.find((l) => l.id === id)?.name ?? '');

  const current = (id: string) => state().tasks.filter((t) => t.id === id);

  return { current, save, add, patch, complete, remove, copyTo, reorder, addList, duplicateList, deleteList, moveList, moveGroup, addGroup, ungroup, listName, purge, today, ask };
}
export type Actions = ReturnType<typeof createActions>;
