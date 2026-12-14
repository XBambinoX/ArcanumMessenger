# ArcanumMessenger

**Your messages. Your key.**

ArcanumMessenger is an open-source, end-to-end encrypted messenger built around one idea: whoever stores your messages should never be able to read them. Chat keys are generated and wrapped on the client with ECDH, so text, voice notes, photos and video are all ciphertext before they leave your device. There's no switch that turns encryption off – and since the source is public, that's something you can check instead of taking on faith.

---

## License

This project is licensed under the **[PolyForm Noncommercial 1.0.0 License](https://polyformproject.org/licenses/noncommercial/1.0.0/)**.
You may use, modify, and distribute the code **for non-commercial purposes only**.

## Contributors

<a href="https://github.com/Blackcat-404">
  <img src="https://avatars.githubusercontent.com/u/186369840?v=4" width="70" style="margin-right:15px;" title="Blackcat-404 – Core Developer" />
</a>
<a href="https://github.com/XBambinoX">
  <img src="https://avatars.githubusercontent.com/u/108579760?v=4" width="70" title="XBambinoX – Backend & SQL Server" />
</a>

---

## Features

- **Everything is encrypted, media included:** messages, photos, voice notes and video are ciphertext before they leave your device – the server never holds a readable copy of anything.
- **No phone number:** sign-up asks for a username, a password and an email for a one-time code. The email isn't kept either – only a one-way hash to catch duplicate accounts, so nobody can recover the address from the database.
- **Verifiable, not just claimed:** every line that generates, wraps and stores keys is public, and it's the same code whether you use our instance or run your own.
- **No central account recovery:** a BIP39 recovery phrase generated on your own client is the only way back in, and the server never stores it.
- **Deletion that actually deletes:** background jobs hard-delete expired messages, chats, orphaned media and dead sessions from the database and object storage.
- **Full visibility into your account:** see every signed-in device and revoke any of them instantly.
- **Your history goes with you:** export any chat to a ZIP – a `messages.html` that looks like the chat, a `result.json` for scripts, and the media, optionally password-protected. It's decrypted on your device, never on the server.
- **A desktop app that brings its own code:** on Linux the client ships inside the app instead of coming from the server, so even a tampered server can't hand you different JavaScript to handle your keys. It waits in the system tray with notifications and an unread badge.
- **Everything you'd expect day to day:** direct chats, groups, Saved Messages, photos/voice/video/GIFs/stickers, replies, forwarding, reactions, editing, quick-reply, contacts with blocking, TOTP two-factor auth, light/dark themes and multiple languages.

## Screenshots

<img width="1830" height="958" alt="2026-08-12_22-34-49" src="https://github.com/user-attachments/assets/89a0c7a9-d730-4255-9c5d-6a1979f1675d" />
<img width="1830" height="957" alt="2026-08-12_22-35-32" src="https://github.com/user-attachments/assets/63804dd7-dd30-46eb-b9cb-a926bcbde1e7" />
<img width="1828" height="957" alt="2026-08-12_22-51-43" src="https://github.com/user-attachments/assets/1cfa5fd2-b929-4ee4-84a6-5c8a8bc5933d" />

---

## Tech Stack

**Backend**
- ASP.NET Core 10 Web API (C#)
- Entity Framework Core + PostgreSQL
- SignalR for real-time updates
- Redis for caching and presence
- MinIO (S3-compatible) for encrypted media storage – the `bitnamilegacy/minio` image, since the official `minio/minio` images were discontinued; it's frozen at its last release and gets no security updates
- Argon2 password hashing, JWT bearer auth with refresh-token rotation, TOTP two-factor auth

**Frontend**
- React 19 + TypeScript, built with Vite
- Web Crypto API (`crypto.subtle`) for all client-side encryption and key handling
- `@microsoft/signalr` for the real-time connection

**Desktop**
- Electron, with the same React client bundled inside the app; only the API and the SignalR connection go to the server

**Infrastructure**
- Docker Compose for local development
- nginx reverse proxy with TLS in front of a static production build
- GitHub Actions builds the production images for amd64 and arm64 into GHCR, a single-file installer (.NET + Spectre.Console) for Linux, macOS and Windows, and the desktop app as an AppImage, a .deb and an .rpm

---

## Desktop App (Linux)

Get it from the [latest release](https://github.com/XBambinoX/ArcanumMessenger/releases/latest):

- **AppImage**, any distribution: `chmod +x arcanum-messenger-*-x86_64.AppImage` and run it – it adds itself to the application menu. It needs FUSE 2: `fuse2` on Arch, `libfuse2t64` on Ubuntu 24.04+ (`libfuse2` before), `fuse-libs` on Fedora.
- **Debian, Ubuntu:** `sudo apt install ./arcanum-messenger-*-amd64.deb`
- **Fedora:** `sudo dnf install ./arcanum-messenger-*-x86_64.rpm`

It doesn't update itself: install the newer file the same way. `sha256sum -c SHA256SUMS --ignore-missing` checks a download against the release's checksums.

On first start it asks for your server's address, the one you'd open in a browser. If the server uses the installer's certificate, trust its CA first – see [Trusting the certificate](#trusting-the-certificate).

---

## Want To Run Your Own?

You don't need a data center or a domain: a spare laptop or a Raspberry Pi at home is enough. To reach it from outside your home network, [Tailscale](https://tailscale.com/) puts your server and your devices on one free private network – no port forwarding, no domain, no public IP. That's how we run our own instance.

---

# Installation Instructions

Everything below is for running your own instance.

It's the production setup: nginx serves the client as a static bundle, terminates TLS and proxies the API and SignalR, while the database, cache, object storage and API stay off the host network. The images are prebuilt for amd64 and arm64, so the server only downloads them – no compiling, no source code needed.

### Prerequisites

- Docker with its Compose plugin: [Docker Engine](https://docs.docker.com/engine/install/) on Linux (a Raspberry Pi with a 64-bit OS will do), [Docker Desktop](https://www.docker.com/products/docker-desktop/) on macOS or Windows
- An SMTP account, for account confirmation and password recovery emails

---

### Installation

1. **Download the installer and run it.** It's a single file with nothing else to install – every build is on the [latest release](https://github.com/XBambinoX/ArcanumMessenger/releases/latest).

   **Linux** – on a Raspberry Pi 4/5, take `arcanum-linux-arm64` instead:
   ```
   curl -fLo arcanum https://github.com/XBambinoX/ArcanumMessenger/releases/latest/download/arcanum-linux-x64
   chmod +x arcanum
   ./arcanum install
   ```

   **macOS** – on an Intel Mac, take `arcanum-macos-x64` instead:
   ```
   curl -fLo arcanum https://github.com/XBambinoX/ArcanumMessenger/releases/latest/download/arcanum-macos-arm64
   chmod +x arcanum
   ./arcanum install
   ```
   It isn't signed by Apple, so if you download it with a browser instead, macOS won't open it until you run `xattr -d com.apple.quarantine arcanum`.

   **Windows** – start Docker Desktop, then download [`arcanum-windows-x64.exe`](https://github.com/XBambinoX/ArcanumMessenger/releases/latest/download/arcanum-windows-x64.exe) and double-click it. It isn't signed either, so the first time SmartScreen says "Windows protected your PC" – click "More info", then "Run anyway".

2. **Answer its questions.** It checks Docker, generates the secrets into `~/.arcanum/.env` (asking only for the SMTP mailbox), creates a TLS certificate for the machine's addresses (LAN IP, Tailscale IP and name, hostname) or takes yours, then starts the stack and waits until it's healthy. On Linux and macOS it offers to copy itself into `/usr/local/bin`, so from then on it's just `arcanum`.

3. **Open one of the addresses it prints** in your browser.

Everything it creates lives in `~/.arcanum` (`%USERPROFILE%\.arcanum` on Windows): the `.env`, the `docker-compose.yml` it runs, the certificate in `certs/` and the CA that signed it in `ca/`. Plain `docker compose ...` works there too.

Run without a command, the installer shows a menu – that's what double-clicking it on Windows does. Or give the command directly: `arcanum update`, `./arcanum update`, or `.\arcanum-windows-x64.exe update` in PowerShell.

| Command | What it does |
|---|---|
| `arcanum update` | pulls the images of this installer's version and restarts; the API applies new database migrations as it starts |
| `arcanum start`, `arcanum stop` | starts or stops everything |
| `arcanum status` | shows the containers and the addresses |
| `arcanum logs [service]` | follows the logs – of everything, or of `api`, `client`, `db`, `redis` or `minio` |
| `arcanum uninstall` | removes the containers – or everything, data included |

**Updating:** download the newer installer over the old one (with your system's file name) and run its update – each installer pulls the images of its own version:
```
sudo curl -fLo /usr/local/bin/arcanum https://github.com/XBambinoX/ArcanumMessenger/releases/latest/download/arcanum-linux-x64
arcanum update
```
It's always safe to re-run: it never changes a value already in `.env`, and keeps the certificate.

### Trusting the certificate

**With Tailscale there's nothing to trust (Linux for now).** If HTTPS certificates are on in your tailnet (admin console → DNS → HTTPS Certificates), the installer offers to put [`tailscale serve`](https://tailscale.com/kb/1312/serve) in front of Arcanum. It gets and renews a Let's Encrypt certificate for `https://<machine>.<tailnet>.ts.net/`, so every device in your tailnet opens it without a warning, phones included. The catch: that name shows up in the public Certificate Transparency logs. To be asked again, delete `TAILSCALE_HTTPS` from `~/.arcanum/.env` and run `arcanum update`; `sudo tailscale serve --https=443 off` turns it off.

For the LAN IP and the hostname, the installer makes its own certificate authority (CA), signs the server's certificate with it and offers to trust it on this computer – the system's list, plus Firefox (and Chrome on Linux), for which it needs `certutil` (`nss` on Arch, `libnss3-tools` on Debian/Ubuntu).

Every other device has to trust the CA once – renewed certificates are signed by the same CA. Copy `~/.arcanum/ca/arcanum-ca.crt` to it (never the `.key` next to it) and:

- **Android:** search Settings for "CA certificate" → Install anyway → pick the file.
- **iPhone, iPad:** open the file (AirDrop or mail it to yourself) → Settings → Profile Downloaded → Install. Then Settings → General → About → Certificate Trust Settings → turn it on.
- **Windows:** double-click it → Install Certificate → Current User → Place all certificates in the following store → Trusted Root Certification Authorities.
- **macOS:** double-click it, then in Keychain Access open it → Trust → When using this certificate: Always Trust.
- **Firefox, anywhere:** Settings → Privacy & Security → Certificates → View Certificates → Authorities → Import.
- **Linux – the desktop app, Chrome, Chromium:** they use your own NSS database (on Arch and Fedora the system's list works too). With `certutil` (`nss` on Arch, `libnss3-tools` on Debian/Ubuntu, `nss-tools` on Fedora):
  ```
  mkdir -p ~/.pki/nssdb
  certutil -d sql:$HOME/.pki/nssdb -A -t "C,," -n "Arcanum CA" -i arcanum-ca.crt
  ```
  Then quit the app from its tray menu and start it again.

Or just click through the browser's warning: the connection is encrypted either way, trusting the CA is what proves it's really your server.

<details>
<summary>Running it without the installer, or from source</summary>

The installer only automates this. Get the repository (`git clone https://github.com/XBambinoX/ArcanumMessenger.git`), then:

1. Copy `.env.example` to `.env` and fill it in. `ENCRYPTION_KEK`, `EMAIL_HASH_PEPPER`, `PUBLIC_ID_HASH_PEPPER` and `JWT_SECRET` each take `openssl rand -base64 32`; the passwords can be any random string. Point `HTTPS_CERT_DIR` at your certificate's folder, or remove it to use `./certs`.
2. Put the certificate and its key into that folder as `arcanum-lan.crt` and `arcanum-lan.key` – nginx has no plain-HTTP fallback.
3. Start it with the published images: `docker compose -f docker-compose.prod.yml up -d` – or build them yourself: `docker compose -f docker-compose.prod.yml -f docker-compose.build.yml up --build -d`. Migrations run when the API starts.

The installer can run images you built yourself, too:
```
ARCANUM_TAG=local docker compose -f docker-compose.prod.yml -f docker-compose.build.yml build
ARCANUM_TAG=local ./arcanum install
```
The installer itself runs from source with the .NET 10 SDK: `dotnet run --project ArcanumMessenger.Installer -- install`.

</details>

---

### Backups

- **`~/.arcanum/.env` – the one that matters most.** `ENCRYPTION_KEK` and the two peppers in it can't be recreated: without them existing accounts can't sign in, and whatever the server encrypted with them stays unreadable. Keep a copy off the machine, in a password manager for example.
- **`~/.arcanum/ca/`** – without it every device has to trust a new CA.
- **The database:**
  ```
  docker exec arcanum-db-prod pg_dump -U arcanum_user -d arcanum --clean --if-exists > arcanum-db-$(date +%F).sql
  ```
- **Media** (already end-to-end encrypted):
  ```
  docker run --rm -v arcanum-prod_minio_data_prod:/data:ro -v "$PWD":/backup alpine \
    tar czf /backup/arcanum-media-$(date +%F).tar.gz -C /data .
  ```

The certificate in `certs/` can simply be created again.

To restore on a fresh machine, put `.env` and `ca/` into `~/.arcanum` **first** – the installer won't pair a new `.env` with old data – and run `arcanum install`. Then, from the folder with the backups, load them while the API is stopped:
```
docker stop arcanum-api-prod arcanum-minio-prod
docker exec -i arcanum-db-prod psql -U arcanum_user -d arcanum < arcanum-db-2026-10-06.sql
docker run --rm -v arcanum-prod_minio_data_prod:/data -v "$PWD":/backup alpine \
  tar xzf /backup/arcanum-media-2026-10-06.tar.gz -C /data
arcanum start
```

---

### Upload Size Limits

nginx caps request bodies under `/api/` at 16 MB (`client_max_body_size` in `ArcanumMessenger.Client/nginx/nginx.conf`). Nothing comes near it: files from 1 MB up go in encrypted 10 MB chunks, and avatars are capped at 10 MB. If you raise `CHUNK_THRESHOLD` (`ArcanumMessenger.Client/src/api/chunkedUpload.ts`) or `CHUNK_SIZE` (`ArcanumMessenger.Client/src/crypto/chunkedMedia.ts`) past 16 MB, raise the nginx limit too – otherwise uploads fail with 413 in production, while dev, behind the Vite proxy, has no limit.
