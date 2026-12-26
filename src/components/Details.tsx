import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { formatDay } from '../../shared/dates.ts';
import { skipToCurrent } from '../../shared/repeat.ts';
import { newTask } from '../../shared/tasks.ts';
import { CATEGORIES, type Step, type Task } from '../../shared/types.ts';
import { uid, type Actions } from '../actions.ts';
import { uploadFile } from '../api.ts';
import { Icon, type IconName } from '../icons.tsx';
import type { MenuItem, MenuState } from '../overlay.tsx';
import { dueItems, reminderItems, repeatItems, repeatLabel } from '../pickers.tsx';
import { Check, Flag, dueText } from './TaskRow.tsx';

/** A text field that saves when focus leaves it or Enter is pressed. */
function Editable({ value, label, multiline, required, onSave }: { value: string; label: string; multiline?: boolean; required?: boolean; onSave: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const save = useRef(onSave);
  save.current = onSave;
  // Saving shortly after typing stops keeps text safe if the tab is closed.
  useEffect(() => {
    if (draft === value || (required && !draft.trim())) return;
    const timer = setTimeout(() => save.current(draft), 400);
    return () => clearTimeout(timer);
  }, [draft, value, required]);
  const commit = () => {
    if (required && !draft.trim()) return setDraft(value);
    if (draft !== value) onSave(draft);
  };
  const props = { 'aria-label': label, value: draft, onBlur: commit, onChange: (e: { target: { value: string } }) => setDraft(e.target.value) };
  return multiline
    ? <textarea {...props} placeholder={label} rows={6} />
    : <input {...props} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />;
}

function Row({ icon, label, active, onClick, onClear, children }: { icon: IconName; label: string; active: boolean; onClick: (e: MouseEvent<HTMLButtonElement>) => void; onClear?: () => void; children?: ReactNode }) {
  return (
    <div className={active ? 'field active' : 'field'}>
      <button onClick={onClick}><Icon name={icon} /><span>{label}{children}</span></button>
      {active && onClear && <button aria-label={`Clear ${label}`} onClick={onClear}><Icon name="close" size={14} /></button>}
    </div>
  );
}

interface Props { task: Task; today: string; actions: Actions; onMenu: (m: MenuState) => void; onClose: () => void; onError: (m: string) => void }

export function Details({ task, today, actions, onMenu, onClose, onError }: Props) {
  const [step, setStep] = useState('');
  const patch = (change: Partial<Task>) => actions.patch([task.id], change);
  const setSteps = (steps: Step[]) => patch({ steps });
  const open = (e: MouseEvent<HTMLButtonElement>, title: string, items: MenuItem[]) => {
    const box = e.currentTarget.getBoundingClientRect();
    onMenu({ x: box.left, y: box.bottom + 4, title, items });
  };

  const attach = async (files: File[]) => {
    try {
      for (const file of files) {
        const saved = await uploadFile(file);
        // Read the task again: it may have changed during the upload.
        actions.save([...actions.current(task.id).map((t) => ({ ...t, files: [...t.files, { id: saved.id, name: file.name, size: saved.size }] }))]);
      }
    } catch (error) {
      onError(`Could not attach the file: ${(error as Error).message}`);
    }
  };

  const promote = (item: Step) => {
    actions.save([
      newTask({ id: uid(), listId: task.listId, title: item.title, completed: item.completed, completedAt: item.completed ? new Date().toISOString() : null, createdAt: new Date().toISOString(), position: task.position - 0.5 }),
      { ...task, steps: task.steps.filter((s) => s.id !== item.id) },
    ]);
  };

  const inMyDay = task.myDayDate === today;
  const missed = task.repeat && task.dueDate && task.dueDate < today && !task.completed;

  return (
    <aside className="panel-side details" aria-label="Task details">
      <div className="card">
        <div className="detail-title">
          <Check done={task.completed} label={task.title} onToggle={() => actions.complete([task.id])} />
          <Editable label="Task title" required value={task.title} onSave={(title) => patch({ title })} />
          <Flag on={task.important} label={task.title} onToggle={() => patch({ important: !task.important })} />
        </div>
        <ul>
          {task.steps.map((s) => (
            <li key={s.id} className={s.completed ? 'step done' : 'step'}>
              <Check done={s.completed} label={s.title} onToggle={() => setSteps(task.steps.map((x) => (x.id === s.id ? { ...x, completed: !x.completed } : x)))} />
              <Editable label="Step" required value={s.title} onSave={(title) => setSteps(task.steps.map((x) => (x.id === s.id ? { ...x, title } : x)))} />
              <button aria-label="Promote step to task" title="Promote to task" onClick={() => promote(s)}><Icon name="up" size={14} /></button>
              <button aria-label="Delete step" title="Delete step" onClick={() => setSteps(task.steps.filter((x) => x.id !== s.id))}><Icon name="close" size={14} /></button>
            </li>
          ))}
        </ul>
        <form className="add-step" onSubmit={(e) => { e.preventDefault(); if (step.trim()) { setSteps([...task.steps, { id: uid(), title: step.trim(), completed: false }]); setStep(''); } }}>
          <Icon name="plus" />
          <input aria-label="Add step" placeholder={task.steps.length ? 'Next step' : 'Add step'} value={step} onChange={(e) => setStep(e.target.value)} />
        </form>
      </div>

      <div className="card">
        <Row icon="sun" label={inMyDay ? 'Added to My Day' : 'Add to My Day'} active={inMyDay} onClick={() => patch({ myDayDate: today })} onClear={() => patch({ myDayDate: null })} />
      </div>

      <div className="card">
        <Row icon="bell" label={task.reminderAt ? `Remind me ${new Date(task.reminderAt).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}` : 'Remind me'}
          active={!!task.reminderAt} onClick={(e) => open(e, 'Reminder', reminderItems(today, (reminderAt) => patch({ reminderAt, reminderFired: false })))}
          onClear={() => patch({ reminderAt: null, reminderFired: false })} />
        <Row icon="calendar" label={task.dueDate ? dueText(task.dueDate, today, task.completed) : 'Add due date'} active={!!task.dueDate}
          onClick={(e) => open(e, 'Due', dueItems(today, (dueDate) => patch({ dueDate })))} onClear={() => patch({ dueDate: null, repeat: null })} />
        <Row icon="repeat" label={task.repeat ? repeatLabel(task.repeat) : 'Repeat'} active={!!task.repeat}
          onClick={(e) => open(e, 'Repeat', repeatItems((repeat) => patch({ repeat, dueDate: task.dueDate ?? today })))} onClear={() => patch({ repeat: null })} />
      </div>

      {missed && skipToCurrent(task, today).dueDate !== task.dueDate && (
        <div className="notice">
          <p>This repeating task has missed dates.</p>
          <button onClick={() => actions.save([skipToCurrent(task, today)])}>Skip to {formatDay(skipToCurrent(task, today).dueDate!, today)}</button>
        </div>
      )}

      <div className="card">
        <Row icon="tag" label="Pick a category" active={false} onClick={(e) => open(e, 'Categories', CATEGORIES.map((c) => ({
          label: c, checked: task.categories.includes(c),
          onSelect: () => patch({ categories: task.categories.includes(c) ? task.categories.filter((x) => x !== c) : [...task.categories, c] }),
        })))}>
          {task.categories.map((c) => <em key={c} className={`category ${c.toLowerCase()}`}>{c}</em>)}
        </Row>
      </div>

      <div className="card">
        {task.files.map((f) => (
          <div key={f.id} className="file">
            <a href={`api/files/${f.id}?name=${encodeURIComponent(f.name)}`} download={f.name}><Icon name="clip" /> {f.name}</a>
            <small>{Math.max(1, Math.round(f.size / 1024))} KB</small>
            <button aria-label={`Remove ${f.name}`} onClick={() => { patch({ files: task.files.filter((x) => x.id !== f.id) }); actions.purge([{ ...task, files: [f] }]); }}><Icon name="close" size={14} /></button>
          </div>
        ))}
        <label className="field add-file">
          <Icon name="clip" /><span>Add file</span>
          <input type="file" multiple onChange={(e) => { if (e.target.files?.length) void attach(Array.from(e.target.files)); e.target.value = ''; }} />
        </label>
      </div>

      <div className="card note"><Editable multiline label="Add note" value={task.note} onSave={(note) => patch({ note })} /></div>

      <footer>
        <button aria-label="Hide details" onClick={onClose}><Icon name="arrow" /></button>
        <small>{task.completedAt ? `Completed ${new Date(task.completedAt).toLocaleDateString()}` : `Created ${new Date(task.createdAt).toLocaleDateString()}`}</small>
        <button aria-label="Delete task" onClick={() => actions.remove([task.id])}><Icon name="trash" /></button>
      </footer>
    </aside>
  );
}
