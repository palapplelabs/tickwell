import { useCallback, useEffect, useRef, useState } from 'react';
import type { Change, Kind } from '../server/db.ts';
import type { Settings, State } from '../shared/types.ts';
import { getState, sendJson } from './api.ts';

export const put = <T extends { id: string }>(kind: Kind, value: T): Change => ({ kind, id: value.id, value });
export const drop = (kind: Kind, id: string): Change => ({ kind, id, value: null });

function applyChanges(state: State, changes: Change[]): State {
  return changes.reduce((next, { kind, id, value }) => {
    const items = next[kind] as { id: string }[];
    const exists = items.some((item) => item.id === id);
    const updated = !value ? items.filter((item) => item.id !== id)
      : exists ? items.map((item) => (item.id === id ? value : item)) : [...items, value];
    return { ...next, [kind]: updated };
  }, state);
}

/** Holds app data, applies edits immediately and saves them in order. */
export function useStore() {
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState('');
  const current = useRef<State | null>(null);
  const queue = useRef(Promise.resolve());
  const edits = useRef(0);

  const replace = useCallback((next: State) => {
    current.current = next;
    setState(next);
  }, []);

  const load = useCallback(async () => {
    const before = edits.current;
    try {
      const next = await getState();
      // An edit made while loading is newer than this response.
      if (edits.current === before) replace(next);
    } catch (e) {
      setError(`Could not load your tasks: ${(e as Error).message}`);
    }
  }, [replace]);

  /** Reloads after pending saves, picking up changes made in other tabs. */
  const refresh = useCallback(() => {
    queue.current = queue.current.then(load);
    return queue.current;
  }, [load]);

  useEffect(() => {
    void refresh();
    const onFocus = () => { if (document.visibilityState === 'visible') void refresh(); };
    addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [refresh]);

  const save = useCallback((request: () => Promise<unknown>) => {
    queue.current = queue.current.then(request).then(
      () => undefined,
      async (e: Error) => {
        setError(`Your last change was not saved: ${e.message}`);
        await load();
      },
    );
  }, [load]);

  const commit = useCallback((changes: Change[]) => {
    if (!current.current || changes.length === 0) return;
    edits.current += 1;
    replace(applyChanges(current.current, changes));
    save(() => sendJson('api/changes', 'POST', changes));
  }, [replace, save]);

  const setSettings = useCallback((patch: Partial<Settings>) => {
    if (!current.current) return;
    const settings = { ...current.current.settings, ...patch };
    edits.current += 1;
    replace({ ...current.current, settings });
    save(() => sendJson('api/settings', 'PUT', settings));
  }, [replace, save]);

  return { state, current, error, setError, commit, setSettings, refresh };
}
