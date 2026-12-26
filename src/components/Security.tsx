import { useEffect, useState } from 'react';
import { addPasskey, createDeviceLink, describeAuthError, deviceName, listPasskeys, removePasskey, signOut, type PasskeyInfo } from '../auth.ts';

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' }) : 'never');

/** Settings section: the devices that can sign in, plus sign out. Hidden when sign-in is switched off. */
export function Security({ onError }: { onError: (message: string) => void }) {
  const [keys, setKeys] = useState<PasskeyInfo[] | null>(null);
  const [link, setLink] = useState('');
  const refresh = () => listPasskeys().then(setKeys).catch(() => setKeys(null));
  useEffect(() => { void refresh(); }, []);

  const attempt = (action: () => Promise<unknown>) => action().then(refresh).catch((e) => onError(describeAuthError(e)));
  const makeLink = () => createDeviceLink().then(setLink).catch((e) => onError(describeAuthError(e)));

  if (!Array.isArray(keys)) return null;
  return (
    <section>
      <h3>Sign-in</h3>
      <ul className="passkeys">
        {keys.map((k) => (
          <li key={k.id}>
            <span>{k.name}<small> · added {when(k.createdAt)} · last used {when(k.lastUsedAt)}</small></span>
            {keys.length > 1 && <button className="link" onClick={() => void attempt(() => removePasskey(k.id))}>Remove</button>}
          </li>
        ))}
      </ul>
      <button className="link" onClick={() => void attempt(() => addPasskey(deviceName()))}>Add a passkey on this device</button>
      <button className="link" onClick={() => void makeLink()}>Link another device</button>
      {link && (
        <p className="device-link">
          Open this one-time link on the other device within 15 minutes:
          <input readOnly value={link} aria-label="Setup link" onFocus={(e) => e.currentTarget.select()} />
        </p>
      )}
      <button className="link" onClick={() => void signOut().then(() => location.reload())}>Sign out</button>
    </section>
  );
}
