import type { Settings as Values, State } from '../../shared/types.ts';
import { Icon } from '../icons.tsx';
import { Security } from './Security.tsx';

type Flag = { [K in keyof Values]: Values[K] extends boolean ? K : never }[keyof Values];

const GROUPS: [string, [Flag, string][]][] = [
  ['General', [
    ['confirmDelete', 'Confirm before deleting'], ['addOnTop', 'Add new tasks on top'], ['starredToTop', 'Move important tasks to top'],
    ['sound', 'Play completion sound'], ['contextMenus', 'Show right-click menus'], ['notifications', 'Reminder notifications'], ['dark', 'Dark mode'],
  ]],
  ['Smart lists', [
    ['showImportant', 'Important'], ['showPlanned', 'Planned'], ['showAll', 'All'], ['showCompleted', 'Completed'],
    ['autoHideEmpty', 'Auto-hide empty smart lists'], ['dueTodayInMyDay', "Show tasks due today in My Day"],
  ]],
];

export function Settings({ state, onChange, onClose, onError }: { state: State; onChange: (patch: Partial<Values>) => void; onClose: () => void; onError: (m: string) => void }) {
  const toggle = async (key: Flag, value: boolean) => {
    if (key === 'notifications' && value) {
      const permission = 'Notification' in window ? await Notification.requestPermission() : 'denied';
      if (permission !== 'granted') onError('The browser blocked notifications. Reminders will still appear inside the app.');
    }
    onChange({ [key]: value });
  };
  const exportData = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
    link.download = 'tickwell-export.json';
    link.click();
    URL.revokeObjectURL(link.href);
  };
  return (
    <aside className="panel-side" aria-label="Settings">
      <header><h2>Settings</h2><button aria-label="Close settings" onClick={onClose}><Icon name="close" /></button></header>
      {GROUPS.map(([title, rows]) => (
        <section key={title}>
          <h3>{title}</h3>
          {rows.map(([key, label]) => (
            <label key={key} className="switch">
              <span>{label}</span>
              <input type="checkbox" role="switch" checked={state.settings[key]} onChange={(e) => void toggle(key, e.target.checked)} />
            </label>
          ))}
        </section>
      ))}
      <Security onError={onError} />
      <section><h3>Your data</h3><button className="link" onClick={exportData}>Export as JSON</button></section>
    </aside>
  );
}
