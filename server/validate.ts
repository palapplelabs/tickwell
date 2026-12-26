/** Minimal shape checks for data arriving over HTTP. */
type Check = (value: unknown) => boolean;

const str: Check = (v) => typeof v === 'string';
const id: Check = (v) => typeof v === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(v);
const bool: Check = (v) => typeof v === 'boolean';
const num: Check = (v) => typeof v === 'number' && Number.isFinite(v);
const nullable = (check: Check): Check => (v) => v === null || check(v);
const arrayOf = (check: Check): Check => (v) => Array.isArray(v) && v.every(check);
const shape = (fields: Record<string, Check>): Check => (v) =>
  typeof v === 'object' && v !== null && !Array.isArray(v) &&
  Object.keys(v).every((key) => Object.hasOwn(fields, key)) &&
  Object.entries(fields).every(([key, check]) => check((v as Record<string, unknown>)[key]));
const day: Check = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const time: Check = (v) => typeof v === 'string' && !Number.isNaN(Date.parse(v));

const step = shape({ id, title: str, completed: bool });
const file = shape({ id, name: str, size: num });
const repeat = shape({
  unit: (v) => ['day', 'week', 'month', 'year'].includes(v as string),
  interval: (v) => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 999,
  anchor: (v) => v === undefined || (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 31),
  weekdays: arrayOf((v) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 6),
});

export const validators = {
  tasks: shape({
    id, listId: id, title: str, note: str, completed: bool, completedAt: nullable(time), important: bool,
    myDayDate: nullable(day), dueDate: nullable(day), reminderAt: nullable(time), reminderFired: bool,
    repeat: nullable(repeat), categories: arrayOf(str), steps: arrayOf(step), files: arrayOf(file),
    position: num, createdAt: time, spawnedId: nullable(id),
  }),
  lists: shape({ id, name: str, groupId: nullable(id), position: num }),
  groups: shape({ id, name: str, position: num, collapsed: bool }),
};

export function isSettings(value: unknown, defaults: object): boolean {
  if (typeof value !== 'object' || value === null) return false;
  return Object.entries(defaults).every(([key, fallback]) => typeof (value as Record<string, unknown>)[key] === typeof fallback);
}
