import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Icon, type IconName } from './icons.tsx';

export interface MenuItem {
  label: string; icon?: IconName; hint?: string; danger?: boolean; checked?: boolean; separator?: boolean;
  onSelect?: () => void; submenu?: MenuItem[]; panel?: (close: () => void) => ReactNode;
}
export interface MenuState { x: number; y: number; title?: string; items: MenuItem[] }

export function Menu({ menu, onClose }: { menu: MenuState; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState<MenuState>(menu);
  const [panel, setPanel] = useState<MenuItem['panel']>();
  const [pos, setPos] = useState({ left: menu.x, top: menu.y });

  useEffect(() => { setPage(menu); setPanel(undefined); }, [menu]);
  useLayoutEffect(() => {
    const box = ref.current!.getBoundingClientRect();
    setPos({
      left: Math.max(8, Math.min(menu.x, window.innerWidth - box.width - 8)),
      top: Math.max(8, Math.min(menu.y, window.innerHeight - box.height - 8)),
    });
  }, [menu, page, panel]);
  useEffect(() => { ref.current?.querySelector<HTMLElement>('button, input')?.focus(); }, [page, panel]);

  const select = (item: MenuItem) => {
    if (item.submenu) return setPage({ ...page, title: item.label, items: item.submenu });
    if (item.panel) return setPanel(() => item.panel);
    onClose();
    item.onSelect?.();
  };

  return (
    <div className="scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} onContextMenu={(e) => { e.preventDefault(); onClose(); }}>
      <div className="menu" ref={ref} style={pos} role="menu" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
        {page.title && <div className="menu-title">{page.title}</div>}
        {panel ? panel(onClose) : page.items.map((item) => (
          <button key={item.label} role="menuitem" className={`${item.danger ? 'danger' : ''} ${item.separator ? 'separated' : ''}`} onClick={() => select(item)}>
            {item.icon && <Icon name={item.icon} size={16} />}
            <span>{item.label}</span>
            {item.hint && <small>{item.hint}</small>}
            {item.checked && <Icon name="check" size={16} />}
            {item.submenu && <Icon name="chevron" size={14} />}
          </button>
        ))}
      </div>
    </div>
  );
}

export interface Ask { title: string; body?: string; value?: string; confirm: string; danger?: boolean; onConfirm: (value: string) => void }

export function Dialog({ ask, onClose }: { ask: Ask; onClose: () => void }) {
  const [value, setValue] = useState(ask.value ?? '');
  const needsText = ask.value !== undefined;
  return (
    <div className="scrim dim" onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <form className="dialog" role="dialog" aria-label={ask.title}
        onSubmit={(e) => { e.preventDefault(); if (needsText && !value.trim()) return; onClose(); ask.onConfirm(value.trim()); }}>
        <h2>{ask.title}</h2>
        {ask.body && <p>{ask.body}</p>}
        {needsText && <input autoFocus aria-label={ask.title} value={value} onChange={(e) => setValue(e.target.value)} onFocus={(e) => e.target.select()} />}
        <div className="dialog-actions">
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="submit" autoFocus={!needsText} className={ask.danger ? 'primary danger' : 'primary'}>{ask.confirm}</button>
        </div>
      </form>
    </div>
  );
}
