import type { DragEvent, MouseEvent } from 'react';
import { formatDay } from '../../shared/dates.ts';
import type { Task } from '../../shared/types.ts';
import { Icon } from '../icons.tsx';

export function dueText(due: string, today: string, completed: boolean): string {
  const day = formatDay(due, today);
  return due < today && !completed ? `Overdue, ${day}` : `Due ${day}`;
}

export function Check({ done, label, onToggle }: { done: boolean; label: string; onToggle: () => void }) {
  return (
    <button className="check" role="checkbox" aria-checked={done} aria-label={`Mark "${label}" as ${done ? 'not completed' : 'completed'}`}
      onClick={(e) => { e.stopPropagation(); onToggle(); }}>
      {done && <Icon name="check" size={14} />}
    </button>
  );
}

export function Flag({ on, label, onToggle }: { on: boolean; label: string; onToggle: () => void }) {
  return (
    <button className={on ? 'flag on' : 'flag'} aria-pressed={on} aria-label={`Mark "${label}" as important`}
      onClick={(e) => { e.stopPropagation(); onToggle(); }}>
      <Icon name="flag" filled={on} />
    </button>
  );
}

interface Props {
  task: Task; today: string; grid: boolean; listName: string; selected: boolean;
  onClick: (e: MouseEvent) => void; onContextMenu: (e: MouseEvent) => void;
  onDragStart: (e: DragEvent) => void; onDrop: (e: DragEvent) => void;
  onComplete: () => void; onImportant: () => void;
}

export function TaskRow({ task, today, grid, listName, selected, onComplete, onImportant, ...handlers }: Props) {
  const overdue = task.dueDate !== null && task.dueDate < today && !task.completed;
  const doneSteps = task.steps.filter((s) => s.completed).length;
  return (
    <li className={`task ${selected ? 'selected' : ''} ${task.completed ? 'done' : ''}`} draggable
      onClick={handlers.onClick} onContextMenu={handlers.onContextMenu} onDragStart={handlers.onDragStart}
      onDragOver={(e) => e.preventDefault()} onDrop={handlers.onDrop}>
      <Check done={task.completed} label={task.title} onToggle={onComplete} />
      <div className="task-main">
        <button className="title">{task.title}</button>
        <div className="meta">
          {listName && <span>{listName}</span>}
          {task.myDayDate === today && <span><Icon name="sun" size={12} /> My Day</span>}
          {task.steps.length > 0 && <span>{doneSteps} of {task.steps.length}</span>}
          {!grid && task.dueDate && <span className={overdue ? 'overdue' : ''}><Icon name="calendar" size={12} /> {dueText(task.dueDate, today, task.completed)}</span>}
          {task.repeat && <span title="Repeats"><Icon name="repeat" size={12} /></span>}
          {task.reminderAt && <span title={new Date(task.reminderAt).toLocaleString()}><Icon name="bell" size={12} /></span>}
          {task.files.length > 0 && <span title="Has attachment"><Icon name="clip" size={12} /></span>}
          {task.note && <span title="Has note"><Icon name="note" size={12} /></span>}
          {task.categories.map((c) => <span key={c} className={`category ${c.toLowerCase()}`}>{c}</span>)}
        </div>
      </div>
      {grid && <div className={`due ${overdue ? 'overdue' : ''}`}>{task.dueDate ? formatDay(task.dueDate, today) : ''}</div>}
      <Flag on={task.important} label={task.title} onToggle={onImportant} />
    </li>
  );
}
