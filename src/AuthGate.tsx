import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { SIGNED_OUT } from './api.ts';
import { getStatus, type AuthStatus } from './auth.ts';
import { SignIn } from './components/SignIn.tsx';

const inviteFromHash = () => location.hash.match(/^#\/setup\/([\w-]{20,100})$/)?.[1];

/** Renders the app only for a signed-in visitor. */
export function AuthGate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const [invite, setInvite] = useState(inviteFromHash);

  const refresh = useCallback(() => {
    setFailed(false);
    getStatus().then(setStatus).catch(() => setFailed(true));
  }, []);

  useEffect(() => {
    refresh();
    const signedOut = () => setStatus((s) => (s ? { ...s, authenticated: false } : s));
    const onHash = () => setInvite(inviteFromHash());
    addEventListener(SIGNED_OUT, signedOut);
    addEventListener('hashchange', onHash);
    return () => { removeEventListener(SIGNED_OUT, signedOut); removeEventListener('hashchange', onHash); };
  }, [refresh]);

  const done = () => {
    // Drop the one-time token from the address bar and history.
    if (invite) history.replaceState(null, '', location.pathname + location.search);
    setInvite(undefined);
    refresh();
  };

  if (failed) return <p className="loading">Cannot reach the server. <button className="link" onClick={refresh}>Retry</button></p>;
  if (!status) return <p className="loading">Loading…</p>;
  if (invite || !status.authenticated) return <SignIn invite={invite} hasPasskeys={status.hasPasskeys} onDone={done} />;
  return <>{children}</>;
}
