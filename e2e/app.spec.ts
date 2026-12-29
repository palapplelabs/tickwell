import { expect, test } from '@playwright/test';

test('create a list, work a task through it, and find it again after reload', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('textbox', { name: 'New list' }).fill('Home');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible();

  const add = page.getByRole('textbox', { name: 'Add a task' });
  await add.fill('Water plants');
  await page.getByRole('button', { name: 'Repeat' }).click();
  await page.getByRole('menuitem', { name: 'Daily' }).click();
  await add.press('Enter');

  await page.getByRole('button', { name: 'Water plants', exact: true }).click();
  const details = page.getByRole('complementary', { name: 'Task details' });
  await details.getByRole('textbox', { name: 'Add step' }).fill('Fill the can');
  await page.keyboard.press('Enter');
  await details.getByRole('textbox', { name: 'Add note' }).fill('Balcony first');
  await details.getByRole('textbox', { name: 'Task title' }).click();
  await details.locator('input[type=file]').setInputFiles({ name: 'plan.txt', mimeType: 'text/plain', buffer: Buffer.from('plan') });
  await expect(details.getByRole('link', { name: 'plan.txt' })).toBeVisible();

  await page.getByRole('checkbox', { name: 'Mark "Water plants" as completed' }).first().click();
  await expect(page.getByRole('button', { name: /^Completed 1/ })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('button', { name: 'Water plants', exact: true })).toHaveCount(1);
  await page.getByRole('searchbox', { name: 'Search' }).fill('balcony');
  await expect(page.getByRole('button', { name: 'Water plants', exact: true })).toHaveCount(2);
});

test('attaches several files and keeps a note typed just before reload', async ({ page }, testInfo) => {
  // Repeated runs share one server, so each needs its own task.
  const title = `Paperwork ${testInfo.repeatEachIndex}`;
  await page.goto('/#/inbox');
  const add = page.getByRole('textbox', { name: 'Add a task' });
  await add.fill(title);
  await add.press('Enter');
  await page.getByRole('button', { name: title, exact: true }).click();
  const details = page.getByRole('complementary', { name: 'Task details' });
  await details.locator('input[type=file]').setInputFiles(['a.txt', 'b.txt'].map((name) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(name) })));
  await expect(details.getByRole('link')).toHaveCount(2);
  // Attaching also posts changes, and those can still be in flight, so wait for the one carrying the note.
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/changes') && !!r.request().postData()?.includes('Sign page two'));
  await details.getByRole('textbox', { name: 'Add note' }).fill('Sign page two');
  await saved;
  await page.reload();
  await page.getByRole('button', { name: title, exact: true }).click();
  await expect(details.getByRole('textbox', { name: 'Add note' })).toHaveValue('Sign page two');
});

test('delete asks first', async ({ page }) => {
  await page.goto('/#/inbox');
  const add = page.getByRole('textbox', { name: 'Add a task' });
  await add.fill('Temporary');
  await add.press('Enter');
  await page.getByRole('button', { name: 'Temporary', exact: true }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Delete task' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('button', { name: 'Temporary', exact: true })).toHaveCount(0);
});

test('groups, duplicates, themes, drag reorder and reminders work', async ({ page }) => {
  await page.goto('/#/inbox');
  const newList = page.getByRole('textbox', { name: 'New list' });
  await newList.fill('Errands');
  await newList.press('Enter');
  const add = page.getByRole('textbox', { name: 'Add a task' });
  for (const title of ['First', 'Second']) {
    await add.fill(title);
    await add.press('Enter');
  }
  const rows = page.locator('.task .title');
  await expect(rows).toHaveText(['Second', 'First']);
  await page.locator('.task', { hasText: 'First' }).dragTo(page.locator('.task', { hasText: 'Second' }));
  await expect(rows).toHaveText(['First', 'Second']);

  await page.getByRole('button', { name: 'List options' }).click();
  await page.getByRole('menuitem', { name: 'Change theme' }).click();
  await page.getByRole('menuitem', { name: 'Mist' }).click();
  await expect(page.locator('.app')).toHaveClass(/theme-plum/);

  await page.getByRole('button', { name: 'List options' }).click();
  await page.getByRole('menuitem', { name: 'Duplicate list' }).click();
  await expect(page.getByRole('heading', { name: 'Errands (copy)' })).toBeVisible();
  await expect(rows).toHaveText(['First', 'Second']);

  await page.getByRole('button', { name: 'Create group' }).click();
  await page.getByRole('dialog').getByRole('textbox').fill('Chores');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await page.getByRole('button', { name: 'List options' }).click();
  await page.getByRole('menuitem', { name: 'Move to group' }).click();
  await page.getByRole('menuitem', { name: 'Chores' }).click();
  await expect(page.locator('.nested')).toContainText('Errands (copy)');

  await add.fill('Ring me');
  await page.getByRole('button', { name: 'Remind me' }).click();
  await page.getByRole('menuitem', { name: 'Pick a date and time' }).click();
  await page.getByLabel('Pick a date', { exact: true }).fill('2020-01-01T09:00');
  await page.getByRole('button', { name: 'Save' }).click();
  await add.press('Enter');
  await expect(page.locator('.toast', { hasText: 'Ring me' })).toBeVisible({ timeout: 10_000 });
});
