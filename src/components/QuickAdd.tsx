import { useState, type MouseEvent, type RefObject } from 'react';
import { formatDay } from '../../shared/dates.ts';
import type { Repeat } from '../../shared/types.ts';
import { Icon } from '../icons.tsx';
import type { MenuItem, MenuState } from '../overlay.tsx';
import { dueItems, reminderItems, repeatItems, repeatLabel } from '../pickers.tsx';

interface Draft { dueDate?: string; reminderAt?: string; repeat?: Repeat }

interface Props {
  today: string; inputRef: RefObject<HTMLInputElement | null>;
  onAdd: (title: string, draft: Draft) => void; onMenu: (m: MenuState) => void;
}

export function QuickAdd({ today, inputRef, onAdd, onMenu }: Props) {
  const [title, setTitle] = useState('');
  const [draft, setDraft] = useState<Draft>({});
  const open = (e: MouseEvent<HTMLButtonElement>, heading: string, items: MenuItem[]) => {
    const box = e.currentTarget.getBoundingClientRect();
    onMenu({ x: box.left, y: box.bottom + 4, title: heading, items });
  };
  const set = (patch: Draft) => setDraft((d) => ({ ...d, ...patch }));

  return (
    <form className="quick-add" onSubmit={(e) => {
      e.preventDefault();
      if (!title.trim()) return;
      onAdd(title.trim(), draft);
      setTitle('');
      setDraft({});
    }}>
      <Icon name="plus" />
      <input ref={inputRef} aria-label="Add a task" placeholder="Add a task" value={title} onChange={(e) => setTitle(e.target.value)} />
      <button type="button" aria-label="Add due date" title="Add due date" onClick={(e) => open(e, 'Due', dueItems(today, (dueDate) => set({ dueDate })))}>
        <Icon name="calendar" />{draft.dueDate && <span>{formatDay(draft.dueDate, today)}</span>}
      </button>
      <button type="button" aria-label="Remind me" title="Remind me" onClick={(e) => open(e, 'Reminder', reminderItems(today, (reminderAt) => set({ reminderAt })))}>
        <Icon name="bell" />{draft.reminderAt && <span>{new Date(draft.reminderAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span>}
      </button>
      <button type="button" aria-label="Repeat" title="Repeat" onClick={(e) => open(e, 'Repeat', repeatItems((repeat) => set({ repeat })))}>
        <Icon name="repeat" />{draft.repeat && <span>{repeatLabel(draft.repeat)}</span>}
      </button>
      <button type="submit" className="primary" disabled={!title.trim()}>Add</button>
    </form>
  );
}
