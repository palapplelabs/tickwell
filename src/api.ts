export const SIGNED_OUT = 'tickwell:signed-out';

/** Paths are relative so the app works under a prefix such as /tickwell/. */
async function call(path: string, init?: RequestInit) {
  const res = await fetch(path, init);
  if (res.status === 401 && !path.startsWith('api/auth/')) dispatchEvent(new Event(SIGNED_OUT));
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? `Request failed (${res.status})`);
  return res.json();
}

export const getState = () => call('api/state');

export const sendJson = (path: string, method: string, body?: unknown) =>
  call(path, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });

export const uploadFile = (file: File): Promise<{ id: string; size: number }> =>
  call('api/files', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file });

export const deleteFile = (id: string) => call(`api/files/${id}`, { method: 'DELETE' });
