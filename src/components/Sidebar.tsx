import { useState, type DragEvent, type MouseEvent } from 'react';
import { INBOX_ID, type Group, type List, type State } from '../../shared/types.ts';
import { inView, viewPrefs } from '../../shared/views.ts';
import type { Actions } from '../actions.ts';
import { Icon, type IconName } from '../icons.tsx';
import type { MenuState } from '../overlay.tsx';
import { put, drop, type useStore } from '../store.ts';
import { listMenu } from '../listMenu.ts';

const SMART: { id: string; name: string; icon: IconName }[] = [
  { id: 'myday', name: 'My Day', icon: 'sun' }, { id: 'important', name: 'Important', icon: 'flag' },
  { id: 'planned', name: 'Planned', icon: 'calendar' }, { id: 'all', name: 'All', icon: 'stack' },
  { id: 'completed', name: 'Completed', icon: 'done' }, { id: INBOX_ID, name: 'Tasks', icon: 'inbox' },
];
export const smartInfo = (id: string) => SMART.find((s) => s.id === id);

interface Props {
  state: State; view: string; today: string; actions: Actions; commit: ReturnType<typeof useStore>['commit'];
  onView: (id: string) => void; onMenu: (m: MenuState) => void; onToggle: () => void;
}

export function Sidebar({ state, view, today, actions, commit, onView, onMenu, onToggle }: Props) {
  const [name, setName] = useState('');
  const { settings, lists, groups } = state;
  const sorted = <T extends { position: number }>(items: T[]) => [...items].sort((a, b) => a.position - b.position);
  const count = (id: string) => state.tasks.filter((t) => !t.completed && inView(t, id, today, settings)).length;

  const visible = SMART.filter(({ id }) => {
    const enabled = { important: settings.showImportant, planned: settings.showPlanned, all: settings.showAll, completed: settings.showCompleted }[id] ?? true;
    const hideEmpty = settings.autoHideEmpty && ['important', 'planned', 'all'].includes(id) && count(id) === 0;
    return enabled && !hideEmpty;
  });

  const open = (e: MouseEvent, menu: Omit<MenuState, 'x' | 'y'>) => {
    e.preventDefault();
    onMenu({ ...menu, x: e.clientX, y: e.clientY });
  };

  const dropOn = (e: DragEvent, listId: string) => {
    e.preventDefault();
    const taskIds = e.dataTransfer.getData('text/task-ids');
    if (taskIds) return actions.patch(JSON.parse(taskIds), { listId });
    const moved = lists.find((l) => l.id === e.dataTransfer.getData('text/list-id'));
    const target = lists.find((l) => l.id === listId);
    if (moved && target && moved !== target) commit([put('lists', { ...moved, groupId: target.groupId, position: target.position - 0.5 })]);
  };

  const listRow = (list: List) => (
    <li key={list.id}>
      <button className="nav" aria-current={view === list.id} draggable
        onClick={() => onView(list.id)}
        onContextMenu={(e) => open(e, { items: listMenu(list, state, actions, commit, onView) })}
        onDragStart={(e) => e.dataTransfer.setData('text/list-id', list.id)}
        onDragOver={(e) => e.preventDefault()} onDrop={(e) => dropOn(e, list.id)}>
        <Icon name="list" /><span>{list.name}</span>
        <small>{count(list.id) || ''}</small>
      </button>
    </li>
  );

  const groupMenu = (group: Group) => [
    { label: 'New list in group', icon: 'plus' as const, onSelect: () => actions.ask({ title: 'New list', value: 'Untitled list', confirm: 'Create', onConfirm: (v) => onView(actions.addList(v, group.id)) }) },
    { label: 'Rename group', icon: 'edit' as const, onSelect: () => actions.ask({ title: 'Rename group', value: group.name, confirm: 'Save', onConfirm: (v) => commit([put('groups', { ...group, name: v })]) }) },
    { label: 'Move group up', icon: 'up' as const, onSelect: () => actions.moveGroup(group.id, -1) },
    { label: 'Move group down', icon: 'down' as const, onSelect: () => actions.moveGroup(group.id, 1) },
    lists.some((l) => l.groupId === group.id)
      ? { label: 'Ungroup lists', icon: 'folder' as const, onSelect: () => actions.ungroup(group.id) }
      : { label: 'Delete group', icon: 'trash' as const, danger: true, onSelect: () => commit([drop('groups', group.id)]) },
  ];

  return (
    <nav className="sidebar" aria-label="Lists">
      <div className="brand">
        <button aria-label="Toggle sidebar" onClick={onToggle}><Icon name="menu" /></button>
        <img src="logo.png" alt="Tickwell" width="926" height="209" />
      </div>
      <ul>
        {visible.map((s) => (
          <li key={s.id}>
            <button className="nav" aria-current={view === s.id} onClick={() => onView(s.id)}
              onDragOver={s.id === INBOX_ID ? (e) => e.preventDefault() : undefined}
              onDrop={s.id === INBOX_ID ? (e) => dropOn(e, INBOX_ID) : undefined}>
              <Icon name={s.icon} /><span>{s.name}</span>
              <small>{s.id === 'completed' ? '' : count(s.id) || ''}</small>
            </button>
          </li>
        ))}
      </ul>
      <hr />
      <ul className="custom">
        {sorted(groups).map((group) => (
          <li key={group.id}>
            <button className="nav group" aria-expanded={!group.collapsed}
              onClick={() => commit([put('groups', { ...group, collapsed: !group.collapsed })])}
              onContextMenu={(e) => open(e, { items: groupMenu(group) })}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const moved = lists.find((l) => l.id === e.dataTransfer.getData('text/list-id'));
                if (moved) commit([put('lists', { ...moved, groupId: group.id })]);
              }}>
              <Icon name="folder" /><span>{group.name}</span>
              <Icon name="chevron" size={14} />
            </button>
            <button className="group-more" aria-label={`Options for group ${group.name}`} onClick={(e) => open(e, { items: groupMenu(group) })}><Icon name="more" size={16} /></button>
            {!group.collapsed && <ul className="nested">{sorted(lists.filter((l) => l.groupId === group.id)).map(listRow)}</ul>}
          </li>
        ))}
        {sorted(lists.filter((l) => !l.groupId || !groups.some((g) => g.id === l.groupId))).map(listRow)}
      </ul>
      <form className="new-list" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { onView(actions.addList(name.trim())); setName(''); } }}>
        <Icon name="plus" />
        <input aria-label="New list" placeholder="New list" value={name} onChange={(e) => setName(e.target.value)} />
        <button type="button" aria-label="Create group" title="Create group"
          onClick={() => actions.ask({ title: 'Create group', value: 'Untitled group', confirm: 'Create', onConfirm: actions.addGroup })}>
          <Icon name="folder" />
        </button>
      </form>
    </nav>
  );
}

export const themeOf = (state: State, view: string) => viewPrefs(state.settings, view).theme;
