import { useEffect, useState } from 'react';
import type { Task } from '../shared/types.ts';
import { put, type useStore } from './store.ts';

/** Raises due reminders while the app is open. */
export function useReminders({ current, commit, refresh }: ReturnType<typeof useStore>) {
  const [reminders, setReminders] = useState<Task[]>([]);

  useEffect(() => {
    const dueNow = () => current.current?.tasks.filter((t) => t.reminderAt && !t.reminderFired && !t.completed && Date.parse(t.reminderAt) <= Date.now()) ?? [];
    const check = async () => {
      if (!dueNow().length) return;
      await refresh(); // another tab may already have handled or changed it
      const due = dueNow();
      const state = current.current;
      if (!state || !due.length) return;
      commit(due.map((t) => put('tasks', { ...t, reminderFired: true })));
      setReminders((shown) => [...shown.filter((s) => !due.some((t) => t.id === s.id)), ...due]);
      if (state.settings.notifications && 'Notification' in window && Notification.permission === 'granted') {
        due.forEach((t) => new Notification('Reminder', { body: t.title, tag: t.id }));
      }
    };
    const timer = setInterval(() => void check(), 5_000);
    return () => clearInterval(timer);
  }, [current, commit, refresh]);

  const dismiss = (id: string) => setReminders((shown) => shown.filter((t) => t.id !== id));
  return { reminders, dismiss };
}
