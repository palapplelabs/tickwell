import { addDays } from '../shared/dates.ts';
import { INBOX_ID, type List, type Task } from '../shared/types.ts';
import type { Actions } from './actions.ts';
import { dueItems } from './pickers.tsx';
import type { MenuItem } from './overlay.tsx';

export function taskMenu(tasks: Task[], lists: List[], actions: Actions): MenuItem[] {
  const ids = tasks.map((t) => t.id);
  const { today } = actions;
  const all = (test: (t: Task) => boolean) => tasks.every(test);
  const inMyDay = all((t) => t.myDayDate === today);
  const important = all((t) => t.important);
  const done = all((t) => t.completed);
  const destinations = [{ id: INBOX_ID, name: 'Tasks' }, ...[...lists].sort((a, b) => a.position - b.position)];
  const pickDate = dueItems(today, (dueDate) => actions.patch(ids, { dueDate })).at(-1)!;

  return [
    { label: inMyDay ? 'Remove from My Day' : 'Add to My Day', icon: 'sun', onSelect: () => actions.patch(ids, { myDayDate: inMyDay ? null : today }) },
    { label: important ? 'Remove importance' : 'Mark as important', icon: 'flag', onSelect: () => actions.patch(ids, { important: !important }) },
    { label: done ? 'Mark as not completed' : 'Mark as completed', icon: 'check', onSelect: () => actions.complete(ids, !done) },
    { label: 'Due today', icon: 'calendar', separator: true, onSelect: () => actions.patch(ids, { dueDate: today }) },
    { label: 'Due tomorrow', icon: 'calendar', onSelect: () => actions.patch(ids, { dueDate: addDays(today, 1) }) },
    { ...pickDate, separator: false },
    { label: 'Remove due date', icon: 'close', onSelect: () => actions.patch(ids, { dueDate: null, repeat: null }) },
    ...(tasks.length === 1 ? [{
      label: 'Create new list from this task', icon: 'plus' as const, separator: true,
      onSelect: () => actions.patch(ids, { listId: actions.addList(tasks[0].title) }),
    }] : []),
    { label: 'Move task to', icon: 'arrow', separator: tasks.length > 1, submenu: destinations.map((l) => ({ label: l.name, onSelect: () => actions.patch(ids, { listId: l.id }) })) },
    { label: 'Copy task to', icon: 'copy', submenu: destinations.map((l) => ({ label: l.name, onSelect: () => actions.copyTo(ids, l.id) })) },
    { label: tasks.length === 1 ? 'Delete task' : `Delete ${tasks.length} tasks`, icon: 'trash', danger: true, separator: true, onSelect: () => actions.remove(ids) },
  ];
}
