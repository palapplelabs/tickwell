import { useState } from 'react';
import { suggestions } from '../../shared/views.ts';
import type { State, Task } from '../../shared/types.ts';
import type { Actions } from '../actions.ts';
import { Icon } from '../icons.tsx';
import { dueText } from './TaskRow.tsx';

const PAGE = 4;

function Block({ title, tasks, today, actions }: { title: string; tasks: Task[]; today: string; actions: Actions }) {
  const [count, setCount] = useState(PAGE);
  if (!tasks.length) return null;
  return (
    <section>
      <h3>{title}</h3>
      <ul>
        {tasks.slice(0, count).map((t) => (
          <li key={t.id} className="card suggestion">
            <div>
              <span>{t.title}</span>
              <small>{actions.listName(t.listId)}{t.dueDate && ` · ${dueText(t.dueDate, today, false)}`}</small>
            </div>
            <button aria-label={`Add "${t.title}" to My Day`} onClick={() => actions.patch([t.id], { myDayDate: today })}><Icon name="plus" /></button>
          </li>
        ))}
      </ul>
      {tasks.length > count && <button className="link" onClick={() => setCount(count + 10)}>More</button>}
    </section>
  );
}

export function Suggestions({ state, today, actions, onClose }: { state: State; today: string; actions: Actions; onClose: () => void }) {
  const { earlier, upcoming, recent } = suggestions(state.tasks, today, state.settings);
  return (
    <aside className="panel-side" aria-label="Suggestions">
      <header><h2>Suggestions</h2><button aria-label="Close suggestions" onClick={onClose}><Icon name="close" /></button></header>
      <Block title="Earlier" tasks={earlier} today={today} actions={actions} />
      <Block title="Upcoming" tasks={upcoming} today={today} actions={actions} />
      <Block title="Recently added" tasks={recent} today={today} actions={actions} />
      {!earlier.length && !upcoming.length && !recent.length && <p>Nothing to suggest right now.</p>}
    </aside>
  );
}
