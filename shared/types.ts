export interface Step { id: string; title: string; completed: boolean }
export interface FileRef { id: string; name: string; size: number }
export type RepeatUnit = 'day' | 'week' | 'month' | 'year';
export interface Repeat { unit: RepeatUnit; interval: number; weekdays: number[]; anchor?: number }
export interface Task {
  id: string; listId: string; title: string; note: string;
  completed: boolean; completedAt: string | null; important: boolean;
  myDayDate: string | null; dueDate: string | null;
  reminderAt: string | null; reminderFired: boolean;
  repeat: Repeat | null; categories: string[]; steps: Step[]; files: FileRef[];
  position: number; createdAt: string; spawnedId: string | null;
}
export type SortKey = 'importance' | 'due' | 'myday' | 'alpha' | 'created';
export interface Sort { key: SortKey; desc: boolean }
export interface ViewPrefs { view: 'grid' | 'list'; sort: Sort | null; byCategory: boolean; theme: string }
export interface List { id: string; name: string; groupId: string | null; position: number }
export interface Group { id: string; name: string; position: number; collapsed: boolean }
export interface Settings {
  confirmDelete: boolean; addOnTop: boolean; starredToTop: boolean; sound: boolean;
  contextMenus: boolean; notifications: boolean; dark: boolean;
  showImportant: boolean; showPlanned: boolean; showAll: boolean; showCompleted: boolean;
  autoHideEmpty: boolean; dueTodayInMyDay: boolean;
  views: Record<string, ViewPrefs>;
}
export interface State { tasks: Task[]; lists: List[]; groups: Group[]; settings: Settings }

export const INBOX_ID = 'inbox';
export const SMART_IDS = ['myday', 'important', 'planned', 'all', 'completed', INBOX_ID] as const;
export const CATEGORIES = ['Blue', 'Green', 'Orange', 'Purple', 'Red', 'Yellow'];

export const DEFAULT_SETTINGS: Settings = {
  confirmDelete: true, addOnTop: true, starredToTop: true, sound: true,
  contextMenus: true, notifications: false, dark: false,
  showImportant: true, showPlanned: true, showAll: false, showCompleted: false,
  autoHideEmpty: false, dueTodayInMyDay: true, views: {},
};
