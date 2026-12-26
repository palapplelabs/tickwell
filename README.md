<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/logo-dark.png">
    <img src="public/logo.png" alt="Tickwell" width="280">
  </picture>
</p>

<p align="center">
  <strong>A calm, self-hosted task manager. Your tasks stay on your own computer.</strong><br>
  By <a href="https://github.com/palapplelabs">Palapple Labs</a> · MIT licensed
</p>

![Tickwell showing the My Day list with a task open](docs/screenshots/my-day.png)

## Why Tickwell

Tickwell gives you the everyday comfort of a polished to-do app without handing your list to anyone else.
One small Node server, one SQLite database, no accounts service and no tracking.

- **Plan your day.** My Day with suggestions, plus Important, Planned, All and Completed views.
- **Organise your way.** Lists, list groups, categories, themes, sorting, grid and list views.
- **Capture the detail.** Steps, notes, file attachments, due dates, reminders and repeating tasks.
- **Sign in with a passkey.** Touch ID or Face ID. There are no passwords to leak.
- **Own your data.** Everything lives in one folder, with JSON export and a verified backup tool.
- **Take it with you.** A native SwiftUI app for iPhone talks to your own server.

The full list is in [docs/FEATURES.md](docs/FEATURES.md).

## Quick start

You need [Node.js](https://nodejs.org) 24 or newer.

```bash
git clone https://github.com/palapplelabs/tickwell.git
cd tickwell
npm install
npm run build
PUBLIC_ORIGIN=http://localhost:4178 node server/auth-cli.ts invite 15
npm start
```

Open the setup link that `invite` printed and choose **Create passkey**. After that, visit <http://localhost:4178>.
Later devices are added from **Settings > Sign-in > Link another device**.

Your tasks and attachments are stored in `data/`.

Reminders fire while Tickwell is open in a browser tab. It is built for one person: every passkey opens the same tasks.

## Hosting it for your phone and other devices

The server listens on `127.0.0.1` only. To reach it from elsewhere, put an HTTPS reverse proxy in front of it
and tell Tickwell its public address:

```bash
PUBLIC_ORIGIN=https://tasks.example.com npm start
```

| Setting | Meaning |
|---|---|
| `PUBLIC_ORIGIN` | The address people open. Passkeys are tied to it. |
| `BASE_PATH` | URL prefix such as `/tickwell`, if your proxy serves it under one (the proxy strips the prefix). Used for the cookie path and setup links. |
| `PORT` | Defaults to `4178`. |
| `DATA_DIR` | Defaults to `data`. |
| `AUTH_DISABLED=1` | Switches sign-in off, for local development and tests. Refused when `PUBLIC_ORIGIN` is `https://`. |

Create setup links with the same `PUBLIC_ORIGIN`, `BASE_PATH` and `DATA_DIR` as the running server.
`node server/auth-cli.ts logout-all` ends every session.

### Backups

```bash
node server/backup-cli.ts
```

Each run writes a verified, compressed copy of the database (and attachments, when there are any) to `backups/`
and keeps the newest 14. `BACKUP_DIR` and `KEEP` change that. Run it nightly from cron or a systemd timer.

To restore, stop the server, unpack a backup over the database, and start it again:

```bash
gunzip -c backups/tickwell-YYYYMMDD-HHMM.db.gz > data/tickwell.db
rm -f data/tickwell.db-wal data/tickwell.db-shm
```

## iPhone app

The app is in [`ios/`](ios) and needs Xcode, [XcodeGen](https://github.com/yonaskolb/XcodeGen), iOS 17 or newer,
and an Apple Developer team that can use Associated Domains (a paid membership).

1. Create `ios/Local.xcconfig`:

   ```
   DEVELOPMENT_TEAM = YOURTEAMID
   TICKWELL_HOST = tasks.example.com
   // Leave empty at the root, or use a value like tickwell/
   TICKWELL_PATH =
   ```

2. So that passkeys work in the app, serve `https://<your host>/.well-known/apple-app-site-association`
   from your proxy, as JSON:

   ```json
   { "webcredentials": { "apps": ["YOURTEAMID.com.palapple.Tickwell"] } }
   ```

   To use your own bundle identifier, change it in `ios/project.yml` and in this file.

3. Generate and open the project:

   ```bash
   cd ios && xcodegen generate && open Tickwell.xcodeproj
   ```

## Development

```bash
npm run dev        # API on 4178, app with live reload on 5173
npm test           # unit and API tests with coverage
npm run e2e        # browser tests (uses installed Google Chrome)
```

`npm run dev` uses `http://localhost:5173` as its origin, so create its setup link with
`PUBLIC_ORIGIN=http://localhost:5173`.

Keyboard: `n` adds a task, `/` searches, `Delete` removes the selection, `Esc` closes panels.

## License

The code is released under the [MIT License](LICENSE). The Tickwell name and logo are Palapple's and are not
covered by it; please use your own for a fork you distribute. The bundled Figtree font is under the
[SIL Open Font License](ios/Tickwell/Fonts/Figtree-OFL.txt).

Tickwell is an independent project, inspired by the way Microsoft To Do works. It is not affiliated with or endorsed by Microsoft.
