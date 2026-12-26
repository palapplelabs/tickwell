# Tickwell: feature spec (web)

A personal task manager with the same behaviour as Microsoft To Do, using its own
name, icons, colours and backgrounds. Feature list taken from the live web app.
Status: [x] built, [-] left out.

## Sidebar
- [x] Smart lists: My Day, Important, Planned, All, Completed, Tasks, with open counts
- [x] Custom lists and list groups: create, rename, delete, reorder, move into group
- [x] List menu: rename, change theme, duplicate, move up/down, print, delete
- [x] Collapse sidebar

## Task list
- [x] Grid view and list view
- [x] Quick add with due date, reminder, repeat
- [x] Sort: importance, due date, added to My Day, alphabetical, creation date
- [x] Group by category
- [x] Completed section (collapsible)
- [x] Planned grouped by: Earlier, Today, Tomorrow, rest of week, Later
- [x] My Day date heading and Suggestions panel
- [x] Context menu: My Day, important, complete, due today/tomorrow/remove,
      new list from task, move to, copy to, delete
- [x] Multi-select (Cmd/Ctrl-click, Shift-click)

## Task details
- [x] Title, complete, important
- [x] Steps (add, complete, delete, promote to task)
- [x] My Day, reminder, due date, repeat (daily, weekdays, weekly, monthly, yearly, custom)
- [x] Categories, file attachments, note
- [x] "Skip to current task" for missed recurring tasks
- [x] Created/completed date, hide panel, delete

## Other
- [x] Search
- [x] Settings: confirm delete, add on top, starred to top, completion sound,
      right-click menus, reminder notifications, dark mode, smart list toggles,
      auto-hide empty smart lists, show due-today tasks in My Day
- [x] Export data (JSON)

## Left out
- [-] Outlook links and mail integration (not wanted)
- [-] Planner connection (Microsoft service)
- [-] Share list, Assigned to me, sharing emails: need user accounts and a hosted server

## Known limits
- Reminders fire only while the app is open in a browser tab.
- Single user; the server listens on 127.0.0.1 only.
