import { useState } from 'react';
import { addDays, fromDay, nextMonday, toDay } from '../shared/dates.ts';
import { WEEKDAYS } from '../shared/repeat.ts';
import type { Repeat, RepeatUnit } from '../shared/types.ts';
import type { MenuItem } from './overlay.tsx';

const weekday = (day: string) => fromDay(day).toLocaleDateString('en-US', { weekday: 'short' });
const clock = (date: Date) => date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

function InputPanel({ type, initial, onSave }: { type: 'date' | 'datetime-local'; initial: string; onSave: (v: string) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <form className="panel" onSubmit={(e) => { e.preventDefault(); if (value) onSave(value); }}>
      <input type={type} value={value} aria-label="Pick a date" onChange={(e) => setValue(e.target.value)} />
      <button className="primary">Save</button>
    </form>
  );
}

export function dueItems(today: string, set: (day: string) => void): MenuItem[] {
  const options: [string, string][] = [['Today', today], ['Tomorrow', addDays(today, 1)], ['Next week', nextMonday(today)]];
  return [
    ...options.map(([label, day]) => ({ label, icon: 'calendar' as const, hint: weekday(day), onSelect: () => set(day) })),
    { label: 'Pick a date', icon: 'calendar', separator: true, panel: (close) => <InputPanel type="date" initial={today} onSave={(v) => { set(v); close(); }} /> },
  ];
}

export function reminderItems(today: string, set: (iso: string) => void): MenuItem[] {
  const now = new Date();
  const later = new Date(now);
  later.setHours(Math.min(now.getHours() + 3, 23), 0, 0, 0);
  const at9 = (day: string) => { const d = fromDay(day); d.setHours(9); return d; };
  const options: [string, Date, string][] = [
    ['Later today', later, clock(later)],
    ['Tomorrow', at9(addDays(today, 1)), `${weekday(addDays(today, 1))}, 9 AM`],
    ['Next week', at9(nextMonday(today)), 'Mon, 9 AM'],
  ];
  return [
    ...options.filter(([, date]) => date > now).map(([label, date, hint]) => ({ label, hint, icon: 'bell' as const, onSelect: () => set(date.toISOString()) })),
    { label: 'Pick a date and time', icon: 'bell', separator: true, panel: (close) => <InputPanel type="datetime-local" initial={`${addDays(toDay(now), 1)}T09:00`} onSave={(v) => { set(new Date(v).toISOString()); close(); }} /> },
  ];
}

function CustomRepeat({ onSave }: { onSave: (r: Repeat) => void }) {
  const [interval, setInterval] = useState(1);
  const [unit, setUnit] = useState<RepeatUnit>('week');
  const [days, setDays] = useState<number[]>([]);
  return (
    <form className="panel" onSubmit={(e) => { e.preventDefault(); onSave({ unit, interval, weekdays: unit === 'week' ? days : [] }); }}>
      <div className="row">
        <input type="number" min="1" max="999" required aria-label="Every" value={interval} onChange={(e) => setInterval(Number(e.target.value))} />
        <select aria-label="Unit" value={unit} onChange={(e) => setUnit(e.target.value as RepeatUnit)}>
          {(['day', 'week', 'month', 'year'] as const).map((u) => <option key={u} value={u}>{u}s</option>)}
        </select>
      </div>
      {unit === 'week' && (
        <div className="weekdays">
          {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((label, i) => (
            <button type="button" key={label} aria-pressed={days.includes(i)} onClick={() => setDays(days.includes(i) ? days.filter((d) => d !== i) : [...days, i])}>{label}</button>
          ))}
        </div>
      )}
      <button className="primary">Save</button>
    </form>
  );
}

export function repeatItems(set: (repeat: Repeat) => void): MenuItem[] {
  const simple = (label: string, unit: RepeatUnit): MenuItem => ({ label, icon: 'repeat', onSelect: () => set({ unit, interval: 1, weekdays: [] }) });
  return [
    simple('Daily', 'day'),
    { label: 'Weekdays', icon: 'repeat', onSelect: () => set(WEEKDAYS) },
    simple('Weekly', 'week'), simple('Monthly', 'month'), simple('Yearly', 'year'),
    { label: 'Custom', icon: 'repeat', separator: true, panel: (close) => <CustomRepeat onSave={(r) => { set(r); close(); }} /> },
  ];
}

export function repeatLabel(repeat: Repeat): string {
  const { unit, interval, weekdays } = repeat;
  if (unit === 'week' && interval === 1 && weekdays.join() === WEEKDAYS.weekdays.join()) return 'Weekdays';
  const base = interval === 1 ? { day: 'Daily', week: 'Weekly', month: 'Monthly', year: 'Yearly' }[unit] : `Every ${interval} ${unit}s`;
  const names = [...weekdays].sort().map((d) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]);
  return names.length ? `${base} on ${names.join(', ')}` : base;
}
