# Arcanum Messenger Desktop

Electron app for Arcanum Messenger. It ships its own copy of the web client
(`ArcanumMessenger.Client`) and only talks to the server for `/api` and
`/hubs`.

## How it works

On first run the app shows its server screen (`app://setup/`, the client
build's `setup.html`). It checks the address from the main process -
`GET /api/server` must answer `{"name":"arcanum"}` - and tells apart an
untrusted certificate, an unreachable server and something that isn't
Arcanum. At every start it checks the saved server again and comes back to
this screen if it doesn't answer.

`/api/server` also says which API `protocol` the server speaks. The app
knows which ones its bundled client understands (`SUPPORTED_PROTOCOLS` in
`src/serverCheck.ts`); outside that range it asks to update the app (with a
link to the GitHub release) or the server. When the server's `Protocol`
goes up, move the range here in the same change.

The window opens `https://<your server>/`, but `src/interception.ts`
intercepts every https request to that origin:

- `/api/*` and `/hubs/*` are forwarded to the server unchanged;
- everything else (index.html, JS, CSS, icons) is answered from the client
  build inside the app, with `index.html` for react-router paths.

The page keeps the server's origin, so the `SameSite=Strict` auth cookies,
relative URLs and SignalR work exactly as they do in the browser. The
encryption code, though, is the code that shipped with the app, not
whatever the server sends that day. WebSockets aren't intercepted and go
straight to the server.

Unlike a browser tab, the app keeps the unlocked E2EE identity between
runs, so starting it again doesn't ask for the password. It's encrypted
with the system's password store (KWallet, GNOME Keyring) through
`safeStorage` (`src/identityStore.ts`), kept for the server it was unlocked
on only, and dropped on sign-out or when the session ends. With no
password store nothing is kept, and the password is asked for as in a
browser.

## Development

```bash
npm install
npm run build:client      # builds ../ArcanumMessenger.Client into ./client
npm start                 # asks for the server on first run
ARCANUM_SERVER=https://localhost npm start   # or skip the question for this run
```

The chosen server, language and theme are kept in
`~/.config/Arcanum Messenger/config.json`; delete it to see the first-run
screen again.

The server's certificate has to be trusted by the system. On Linux, Electron
reads `~/.pki/nssdb`, the same place the installer adds its CA to.

## Checks before committing

```bash
npm run lint && npm run typecheck && npm run build && npm test
npm run spike             # interception check against a local echo server
npm run build:client && npm run e2e   # the whole app, against the server at https://localhost
```

`npm run e2e` runs the real app with a throwaway profile and walks the
server screen, the start screen, microphone and camera (Chromium's fake
ones), text size, right-click menus, the kept identity, the window's size
and the tray (hide on close, unread badge, second launch). It needs a
running server this machine trusts (`E2E_SERVER` to point elsewhere); the
tray checks are skipped on desktops without a tray. Then `e2e/session.mjs`
checks, against a stand-in API (`e2e/mock-api.mjs`), that the session
survives what it should: the server down for a moment, a crash right after
a refresh - and that it ends when the server ends it.

`npm run spike` starts `spike/echo-server.mjs` on `https://localhost:8443`
with the installer's certificate (`~/.arcanum/certs`, or pass
`-- <crt> <key>`), and checks in a real Electron window that cookies,
uploads, status codes and the WebSocket handshake all get through the
interception.

## Packaging

```bash
npm run dist:dir          # unpacked, fast: release/linux-unpacked/arcanum-messenger
npm run dist              # AppImage, .deb, .rpm in release/
npm run test:packages     # installs the .deb/.rpm in clean Ubuntu/Fedora containers (Docker)
npm run icons             # after changing build/icon.svg (needs rsvg-convert)
```

Releases don't come from here: a `v1.2.3` tag makes GitHub Actions
(`.github/workflows/build.yml`) build the three packages as version 1.2.3,
run the checks and `test:packages`, and attach them to the GitHub release
with the server's installer. Running that workflow by hand builds the
packages as an artifact of the run, without releasing anything.

The .deb and .rpm put the app in the application menu. The AppImage adds
itself there on every start (`src/appImage.ts`), which also keeps the entry
pointing at it after it's moved or replaced by a newer one. To take it out
again:

```bash
rm ~/.local/share/applications/arcanum-messenger.desktop \
   ~/.local/share/icons/hicolor/512x512/apps/arcanum-messenger.png
```
