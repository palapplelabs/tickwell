import { useEffect, useState } from 'react';
import { addPasskey, describeAuthError, deviceName, passkeysSupported, signIn } from '../auth.ts';

/** Shown instead of the app until someone is signed in. `invite` is set when opened from a setup link. */
export function SignIn({ invite, hasPasskeys, onDone }: { invite?: string; hasPasskeys: boolean; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // The dark-mode choice is stored with the data, which is not readable before sign-in.
  useEffect(() => { document.documentElement.dataset.dark = 'false'; }, []);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await action();
      onDone();
    } catch (e) {
      setError(describeAuthError(e));
      setBusy(false);
    }
  };

  const setup = invite !== undefined;
  const supported = passkeysSupported();
  return (
    <main className="signin">
      <img src="logo.png" alt="Tickwell" width="926" height="209" />
      <h1>{setup ? 'Set up sign-in on this device' : 'Sign in'}</h1>
      {!supported && <p className="error" role="alert">This browser does not support passkeys. Use Safari, Chrome or Edge.</p>}
      {setup && <p>Use Touch ID or Face ID to create a passkey for this device. It stays on the device.</p>}
      {!setup && !hasPasskeys && <p>No passkey has been set up yet. Ask for a one-time setup link.</p>}
      {setup
        ? <button className="primary" disabled={busy || !supported} onClick={() => void run(() => addPasskey(deviceName(), invite))}>Create passkey</button>
        : <button className="primary" disabled={busy || !supported || !hasPasskeys} onClick={() => void run(signIn)}>Sign in with Touch ID or Face ID</button>}
      {error && <p className="error" role="alert">{error}</p>}
    </main>
  );
}
