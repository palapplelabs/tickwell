/** Usage: node scripts/import.ts <export.json>, with the app running. */
import { readFileSync } from 'node:fs';
import { convert } from '../shared/import.ts';

const file = process.argv[2];
if (!file) throw new Error('Give the path of the export file');
const base = process.env.APP_URL ?? 'http://127.0.0.1:4178';
const { lists, tasks } = convert(JSON.parse(readFileSync(file, 'utf8')), new Date());

const changes = [
  ...lists.map((value) => ({ kind: 'lists', id: value.id, value })),
  ...tasks.map((value) => ({ kind: 'tasks', id: value.id, value })),
];
const res = await fetch(`${base}/api/changes`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(changes) });
if (!res.ok) throw new Error(`Import failed, nothing was saved: ${await res.text()}`);

const open = tasks.filter((t) => !t.completed);
console.log({
  lists: lists.length, tasks: tasks.length, open: open.length,
  steps: tasks.reduce((n, t) => n + t.steps.length, 0),
  important: tasks.filter((t) => t.important).length,
  openRepeating: open.filter((t) => t.repeat).length,
});
