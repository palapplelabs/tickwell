import { useEffect, useRef, useState } from 'react';
import { toDay } from '../shared/dates.ts';
import { INBOX_ID } from '../shared/types.ts';
import { createActions } from './actions.ts';
import { Details } from './components/Details.tsx';
import { Settings } from './components/Settings.tsx';
import { Sidebar, themeOf } from './components/Sidebar.tsx';
import { Suggestions } from './components/Suggestions.tsx';
import { TaskView } from './components/TaskView.tsx';
import { Icon } from './icons.tsx';
import { Dialog, Menu, type Ask, type MenuState } from './overlay.tsx';
import { useStore } from './store.ts';
import { useReminders } from './useReminders.ts';

function useToday(): string {
  const [today, setToday] = useState(() => toDay(new Date()));
  useEffect(() => {
    const timer = setInterval(() => setToday(toDay(new Date())), 30_000);
    return () => clearInterval(timer);
  }, []);
  return today;
}

/** The current list is kept in the URL so reload and Back work. */
function useHashView(): [string, (id: string) => void] {
  const read = () => location.hash.slice(2) || 'myday';
  const [view, setView] = useState(read);
  useEffect(() => {
    const onChange = () => setView(read());
    addEventListener('hashchange', onChange);
    return () => removeEventListener('hashchange', onChange);
  }, []);
  return [view, (id) => { location.hash = `/${id}`; setView(id); }];
}

export function App() {
  const store = useStore();
  const today = useToday();
  const [hashView, setView] = useHashView();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [dialog, setDialog] = useState<Ask | null>(null);
  const [side, setSide] = useState<'settings' | 'suggestions' | null>(null);
  const [nav, setNav] = useState(() => window.innerWidth > 720);
  const addRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const { state } = store;
  const { reminders, dismiss } = useReminders(store);
  const actions = createActions(store, today, setDialog);

  useEffect(() => { document.documentElement.dataset.dark = String(state?.settings.dark ?? false); }, [state?.settings.dark]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (menu || dialog) return;
      const typing = (e.target as HTMLElement).matches('input, textarea, select');
      if (e.key === 'Escape') { setSelected([]); setSide(null); (e.target as HTMLElement).blur?.(); return; }
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'n') { e.preventDefault(); addRef.current?.focus(); }
      if (e.key === '/') { e.preventDefault(); searchRef.current?.focus(); }
      if (e.key === 'Delete' || e.key === 'Backspace') actions.remove(selected);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });

  if (!state) return <p className="loading">{store.error || 'Loading…'}</p>;

  const known = state.lists.some((l) => l.id === hashView) || ['myday', 'important', 'planned', 'all', 'completed', INBOX_ID].includes(hashView);
  const view = known ? hashView : INBOX_ID;
  const changeView = (id: string) => {
    setView(id);
    setQuery('');
    setSelected([]);
    setSide(null);
    if (window.innerWidth <= 720) setNav(false);
  };
  const detail = selected.length === 1 ? state.tasks.find((t) => t.id === selected[0]) : undefined;

  return (
    <div className={`app theme-${themeOf(state, view)}`}>
      {nav && <Sidebar state={state} view={view} today={today} actions={actions} commit={store.commit} onView={changeView} onMenu={setMenu} onToggle={() => setNav(false)} />}
      <div className="workspace">
        <div className="topbar">
          {!nav && <button aria-label="Toggle sidebar" onClick={() => setNav(true)}><Icon name="menu" /></button>}
          <label className="search">
            <Icon name="search" />
            <input ref={searchRef} type="search" aria-label="Search" placeholder="Search tasks" value={query} onChange={(e) => { setQuery(e.target.value); setSelected([]); }} />
          </label>
          <button aria-label="Settings" onClick={() => { setSelected([]); setSide(side === 'settings' ? null : 'settings'); }}><Icon name="gear" /></button>
        </div>
        <TaskView state={state} view={view} query={query} today={today} actions={actions} commit={store.commit} setSettings={store.setSettings}
          selected={selected} inputRef={addRef} onSelect={(ids) => { setSelected(ids); if (ids.length) setSide(null); }}
          onMenu={setMenu} onView={changeView} onSuggestions={() => { setSelected([]); setSide(side === 'suggestions' ? null : 'suggestions'); }} />
      </div>
      {side === 'settings' && <Settings state={state} onChange={store.setSettings} onClose={() => setSide(null)} onError={store.setError} />}
      {side === 'suggestions' && <Suggestions state={state} today={today} actions={actions} onClose={() => setSide(null)} />}
      {!side && detail && <Details key={detail.id} task={detail} today={today} actions={actions} onMenu={setMenu} onClose={() => setSelected([])} onError={store.setError} />}
      {menu && <Menu menu={menu} onClose={() => setMenu(null)} />}
      {dialog && <Dialog ask={dialog} onClose={() => setDialog(null)} />}
      <div className="toasts" aria-live="polite">
        {store.error && <div className="toast error">{store.error}<button aria-label="Dismiss" onClick={() => store.setError('')}><Icon name="close" size={14} /></button></div>}
        {reminders.map((t) => (
          <div key={t.id} className="toast">
            <Icon name="bell" />
            <button className="link" onClick={() => { changeView(t.listId); setSelected([t.id]); dismiss(t.id); }}>{t.title}</button>
            <button onClick={() => { actions.patch([t.id], { reminderAt: new Date(Date.now() + 600_000).toISOString(), reminderFired: false }); dismiss(t.id); }}>Snooze 10 min</button>
            <button aria-label="Dismiss" onClick={() => dismiss(t.id)}><Icon name="close" size={14} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}
