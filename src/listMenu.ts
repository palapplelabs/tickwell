import type { List, State, ViewPrefs } from '../shared/types.ts';
import { viewPrefs } from '../shared/views.ts';
import type { Actions } from './actions.ts';
import type { MenuItem } from './overlay.tsx';
import { put, type useStore } from './store.ts';

export const THEMES = ['plain', 'moss', 'clay', 'plum', 'tide', 'dusk'];
const THEME_NAMES: Record<string, string> = { plain: 'Plain', moss: 'Slate', clay: 'Sky', plum: 'Mist', tide: 'Stripes', dusk: 'Navy' };

export function listMenu(list: List, state: State, actions: Actions, commit: ReturnType<typeof useStore>['commit'], onView: (id: string) => void): MenuItem[] {
  const groups = [...state.groups].sort((a, b) => a.position - b.position);
  return [
    { label: 'Rename list', icon: 'edit', onSelect: () => actions.ask({ title: 'Rename list', value: list.name, confirm: 'Save', onConfirm: (name) => commit([put('lists', { ...list, name })]) }) },
    { label: 'Move up', icon: 'up', onSelect: () => actions.moveList(list.id, -1) },
    { label: 'Move down', icon: 'down', onSelect: () => actions.moveList(list.id, 1) },
    ...(groups.length ? [{ label: 'Move to group', icon: 'folder' as const, submenu: [
      ...groups.map((g) => ({ label: g.name, checked: list.groupId === g.id, onSelect: () => commit([put('lists', { ...list, groupId: g.id })]) })),
      { label: 'No group', checked: !list.groupId, onSelect: () => commit([put('lists', { ...list, groupId: null })]) },
    ] }] : []),
    { label: 'Duplicate list', icon: 'copy', onSelect: () => onView(actions.duplicateList(list)) },
    { label: 'Print list', icon: 'print', onSelect: () => { onView(list.id); setTimeout(() => window.print(), 200); } },
    { label: 'Delete list', icon: 'trash', danger: true, separator: true, onSelect: () => actions.deleteList(list, () => onView('inbox')) },
  ];
}

export function themeItem(view: string, state: State, setViews: (views: Record<string, ViewPrefs>) => void): MenuItem {
  const prefs = viewPrefs(state.settings, view);
  return {
    label: 'Change theme', icon: 'theme',
    submenu: THEMES.map((theme) => ({
      label: THEME_NAMES[theme], checked: prefs.theme === theme,
      onSelect: () => setViews({ ...state.settings.views, [view]: { ...prefs, theme } }),
    })),
  };
}
