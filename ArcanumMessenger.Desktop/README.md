# Arcanum Messenger Desktop

Electron app for Arcanum Messenger. It ships its own copy of the web client
(`ArcanumMessenger.Client`) and only talks to the server for `/api` and
`/hubs`.

## How it works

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

## Development

```bash
npm install
npm run build:client      # builds ../ArcanumMessenger.Client into ./client
npm start                 # https://localhost, or ARCANUM_SERVER=https://... npm start
```

The server's certificate has to be trusted by the system. On Linux, Electron
reads `~/.pki/nssdb`, the same place the installer adds its CA to.

## Checks before committing

```bash
npm run lint && npm run typecheck && npm run build && npm test
npm run spike             # interception check against a local echo server
```

`npm run spike` starts `spike/echo-server.mjs` on `https://localhost:8443`
with the installer's certificate (`~/.arcanum/certs`, or pass
`-- <crt> <key>`), and checks in a real Electron window that cookies,
uploads, status codes and the WebSocket handshake all get through the
interception.

## Packaging

```bash
npm run dist:dir          # unpacked, fast: release/linux-unpacked/arcanum-messenger --server=https://...
npm run dist              # AppImage, .deb, .rpm in release/
```
