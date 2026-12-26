import { useState, type DragEvent, type MouseEvent, type RefObject } from 'react';
import { fromDay } from '../../shared/dates.ts';
import { INBOX_ID, type Sort, type SortKey, type State, type Task, type ViewPrefs } from '../../shared/types.ts';
import { categorySections, inView, plannedSections, searchTasks, sortTasks, viewPrefs, type Section } from '../../shared/views.ts';
import type { Actions } from '../actions.ts';
import { Icon, type IconName } from '../icons.tsx';
import { listMenu, themeItem } from '../listMenu.ts';
import type { MenuItem, MenuState } from '../overlay.tsx';
import type { useStore } from '../store.ts';
import { taskMenu } from '../taskMenu.ts';
import { QuickAdd } from './QuickAdd.tsx';
import { smartInfo } from './Sidebar.tsx';
import { TaskRow } from './TaskRow.tsx';

const SORTS: [SortKey, string, IconName][] = [
  ['importance', 'Importance', 'flag'], ['due', 'Due date', 'calendar'], ['myday', 'Added to My Day', 'sun'],
  ['alpha', 'Alphabetically', 'sort'], ['created', 'Creation date', 'plus'],
];
const DONE_PAGE = 50;

interface Props {
  state: State; view: string; query: string; today: string; actions: Actions;
  commit: ReturnType<typeof useStore>['commit']; setSettings: ReturnType<typeof useStore>['setSettings'];
  selected: string[]; inputRef: RefObject<HTMLInputElement | null>;
  onSelect: (ids: string[]) => void; onMenu: (m: MenuState) => void; onView: (id: string) => void; onSuggestions: () => void;
}

export function TaskView({ state, view, query, today, actions, commit, setSettings, selected, inputRef, onSelect, onMenu, onView, onSuggestions }: Props) {
  const [closed, setClosed] = useState<string[]>(['completed', 'earlier']);
  const [doneCount, setDoneCount] = useState(DONE_PAGE);
  const searching = query.trim() !== '';
  const list = state.lists.find((l) => l.id === view);
  const smart = smartInfo(view);
  const title = searching ? `Searching for "${query}"` : list?.name ?? smart?.name ?? '';
  const prefs = viewPrefs(state.settings, view);
  const setPrefs = (change: Partial<ViewPrefs>) => setSettings({ views: { ...state.settings.views, [view]: { ...prefs, ...change } } });
  const grid = !searching && prefs.view === 'grid';

  const matching = searching ? searchTasks(state.tasks, query) : state.tasks.filter((t) => inView(t, view, today, state.settings));
  const order = (tasks: Task[]) => sortTasks(tasks, prefs.sort, state.settings.starredToTop);
  const open = order(matching.filter((t) => !t.completed));
  const done = matching.filter((t) => t.completed).sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''));

  const sections: Section[] = searching ? [{ key: 'results', label: 'Tasks', tasks: [...open, ...done] }]
    : view === 'completed' ? [{ key: 'all-done', label: '', tasks: done }]
    : [
      ...(view === 'planned' ? plannedSections(open, today) : prefs.byCategory ? categorySections(open) : [{ key: 'open', label: '', tasks: open }]),
      ...(view === 'planned' || view === 'all' || !done.length ? [] : [{ key: 'completed', label: 'Completed', tasks: done }]),
    ];
  const limit = (s: Section) => (['completed', 'all-done', 'results'].includes(s.key) ? doneCount : s.tasks.length);
  const isClosed = (key: string) => !searching && closed.includes(key);
  const shown = sections.flatMap((s) => (isClosed(s.key) ? [] : s.tasks.slice(0, limit(s))));

  const click = (e: MouseEvent, task: Task) => {
    if (e.metaKey || e.ctrlKey) return onSelect(selected.includes(task.id) ? selected.filter((id) => id !== task.id) : [...selected, task.id]);
    if (e.shiftKey && selected.length) {
      const ids = shown.map((t) => t.id);
      const [a, b] = [ids.indexOf(selected[0]), ids.indexOf(task.id)].sort((x, y) => x - y);
      if (a >= 0) return onSelect([selected[0], ...ids.slice(a, b + 1).filter((id) => id !== selected[0])]);
    }
    onSelect([task.id]);
  };
  const context = (e: MouseEvent, task: Task) => {
    if (!state.settings.contextMenus) return;
    e.preventDefault();
    const ids = selected.includes(task.id) ? selected : [task.id];
    onSelect(ids);
    onMenu({ x: e.clientX, y: e.clientY, items: taskMenu(state.tasks.filter((t) => ids.includes(t.id)), state.lists, actions) });
  };
  const dragStart = (e: DragEvent, task: Task) =>
    e.dataTransfer.setData('text/task-ids', JSON.stringify(selected.includes(task.id) ? selected : [task.id]));
  const dropOn = (e: DragEvent, target: Task, section: Task[]) => {
    const ids: string[] = JSON.parse(e.dataTransfer.getData('text/task-ids') || '[]');
    if (prefs.sort || searching || view === 'planned') return;
    if (ids.length === 1) actions.reorder(ids[0], target.id, section);
  };

  const menuAt = (e: MouseEvent<HTMLButtonElement>, heading: string, items: MenuItem[]) => {
    const box = e.currentTarget.getBoundingClientRect();
    onMenu({ x: box.left, y: box.bottom + 4, title: heading, items });
  };
  const options = (): MenuItem[] => {
    const theme = themeItem(view, state, (views) => setSettings({ views }));
    return list ? [theme, ...listMenu(list, state, actions, commit, onView)]
      : [theme, { label: 'Print list', icon: 'print', onSelect: () => window.print() }];
  };
  const setSort = (sort: Sort | null) => setPrefs({ sort });

  return (
    <main className="view">
      <header className="view-head">
        <h1>{!searching && <Icon name={smart?.icon ?? 'list'} size={24} />} {title}</h1>
        {!searching && (
          <>
            <button aria-label="List options" onClick={(e) => menuAt(e, 'List options', options())}><Icon name="more" /></button>
            <div className="toggle" role="group" aria-label="Layout">
              <button aria-pressed={prefs.view === 'grid'} onClick={() => setPrefs({ view: 'grid' })}><Icon name="grid" /> Grid</button>
              <button aria-pressed={prefs.view === 'list'} onClick={() => setPrefs({ view: 'list' })}><Icon name="list" /> List</button>
            </div>
            <span className="spacer" />
            <button onClick={(e) => menuAt(e, 'Sort by', SORTS.map(([key, label, icon]) => ({ label, icon, checked: prefs.sort?.key === key, onSelect: () => setSort({ key, desc: false }) })))}><Icon name="sort" /> Sort</button>
            {view !== 'planned' && view !== 'completed' && (
              <button onClick={(e) => menuAt(e, 'Group by', [{ label: 'Categories', icon: 'tag', checked: prefs.byCategory, onSelect: () => setPrefs({ byCategory: !prefs.byCategory }) }])}><Icon name="tag" /> Group</button>
            )}
            {view === 'myday' && <button onClick={onSuggestions}><Icon name="bulb" /> Suggestions</button>}
          </>
        )}
      </header>
      {view === 'myday' && !searching && <p className="date">{fromDay(today).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</p>}
      {prefs.sort && !searching && (
        <div className="chip">
          <button onClick={() => setSort({ ...prefs.sort!, desc: !prefs.sort!.desc })} aria-label="Reverse sort order"><Icon name={prefs.sort.desc ? 'down' : 'up'} size={14} /></button>
          Sorted by {SORTS.find(([key]) => key === prefs.sort!.key)![1].toLowerCase()}
          <button aria-label="Remove sorting" onClick={() => setSort(null)}><Icon name="close" size={14} /></button>
        </div>
      )}
      {!searching && view !== 'completed' && (
        <QuickAdd key={view} today={today} inputRef={inputRef} onMenu={onMenu} onAdd={(text, draft) => actions.add(view, text, draft)} />
      )}
      <div className="scroll" onClick={(e) => { if (e.target === e.currentTarget) onSelect([]); }}>
        {grid && shown.length > 0 && <div className="grid-head"><span>Title</span><span>Due date</span><span>Importance</span></div>}
        {sections.map((s) => (
          <section key={s.key}>
            {s.label && (
              <button className="section-head" aria-expanded={!isClosed(s.key)}
                onClick={() => setClosed(closed.includes(s.key) ? closed.filter((k) => k !== s.key) : [...closed, s.key])}>
                <Icon name="chevron" size={14} /> {s.label} <small>{s.tasks.length}</small>
              </button>
            )}
            {!isClosed(s.key) && (
              <ul className={grid ? 'tasks grid' : 'tasks'}>
                {s.tasks.slice(0, limit(s)).map((t) => (
                  <TaskRow key={t.id} task={t} today={today} grid={grid} selected={selected.includes(t.id)}
                    listName={(searching || smart) && view !== INBOX_ID ? actions.listName(t.listId) : ''}
                    onClick={(e) => click(e, t)} onContextMenu={(e) => context(e, t)}
                    onDragStart={(e) => dragStart(e, t)} onDrop={(e) => dropOn(e, t, s.tasks)}
                    onComplete={() => actions.complete([t.id])} onImportant={() => actions.patch([t.id], { important: !t.important })} />
                ))}
              </ul>
            )}
            {!isClosed(s.key) && s.tasks.length > limit(s) && <button className="link" onClick={() => setDoneCount(doneCount + 200)}>Show more</button>}
          </section>
        ))}
        {!matching.length && <p className="empty">{searching ? 'No tasks match.' : 'Nothing here yet.'}</p>}
      </div>
    </main>
  );
}
