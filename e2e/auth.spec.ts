import { execFileSync } from 'node:child_process';
import { expect, request, test, type Page } from '@playwright/test';

const ORIGIN = 'http://localhost:4198';

/** The same command the owner runs on the server. */
const newSetupLink = () =>
  execFileSync('node', ['server/auth-cli.ts', 'invite', '10'], { env: { ...process.env, DATA_DIR: 'test-results/auth-data', PUBLIC_ORIGIN: ORIGIN } })
    .toString()
    .match(/\S+#\/setup\/\S+/)![0];

async function fingerprintReader(page: Page, verified = true) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: verified, automaticPresenceSimulation: true },
  });
  return (isUserVerified: boolean) => cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified });
}

test('set up with a one-time link, then sign in and out with biometrics', async ({ page, browser }) => {
  const setVerified = await fingerprintReader(page);
  const link = newSetupLink();

  // Without a session the data is closed.
  const stranger = await request.newContext();
  expect((await stranger.get(`${ORIGIN}/api/state`)).status()).toBe(401);

  await page.goto(link);
  await expect(page.getByRole('heading', { name: 'Set up sign-in on this device' })).toBeVisible();
  await page.getByRole('button', { name: 'Create passkey' }).click();
  await expect(page.getByRole('button', { name: 'Settings' })).toBeVisible();
  expect(page.url()).not.toContain('setup'); // the one-time token is not left in the address bar

  await page.reload();
  await expect(page.getByRole('button', { name: 'Settings' })).toBeVisible(); // still signed in

  // The same link cannot be used twice.
  const other = await (await browser.newContext()).newPage();
  await fingerprintReader(other);
  await other.goto(link);
  await other.getByRole('button', { name: 'Create passkey' }).click();
  await expect(other.getByRole('alert')).toContainText('setup link');
  await other.context().close();

  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByText(/added .* last used/)).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();

  // A failed fingerprint or face check is refused.
  await setVerified(false);
  await page.getByRole('button', { name: /Sign in with Touch ID or Face ID/ }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();

  await setVerified(true);
  await page.getByRole('button', { name: /Sign in with Touch ID or Face ID/ }).click();
  await expect(page.getByRole('button', { name: 'Settings' })).toBeVisible();
});

test('a second device is added from a link made while signed in', async ({ page, browser }) => {
  await fingerprintReader(page);
  await page.goto(newSetupLink());
  await page.getByRole('button', { name: 'Create passkey' }).click();
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.locator('.passkeys li').first()).toBeVisible();
  const before = await page.locator('.passkeys li').count();
  await page.getByRole('button', { name: 'Link another device' }).click();
  const link = await page.getByLabel('Setup link').inputValue();
  expect(link).toMatch(/#\/setup\//);

  const phone = await (await browser.newContext()).newPage();
  await fingerprintReader(phone);
  await phone.goto(link);
  await phone.getByRole('button', { name: 'Create passkey' }).click();
  await expect(phone.getByRole('button', { name: 'Settings' })).toBeVisible();

  await page.getByRole('button', { name: 'Close settings' }).click();
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.locator('.passkeys li')).toHaveCount(before + 1);
});
