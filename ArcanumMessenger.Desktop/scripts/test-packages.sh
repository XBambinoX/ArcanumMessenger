#!/bin/sh
# Installs the built .deb and .rpm into clean Ubuntu and Fedora containers
# and starts the app in each, under a virtual display: catches dependencies
# the package doesn't declare, which a developer machine already has.
#   npm run dist && npm run test:packages
# Needs Docker. Doesn't cover the AppImage - containers have no FUSE.
set -eu
cd "$(dirname "$0")/.."

deb=$(ls release/*.deb 2>/dev/null | head -n1)
rpm=$(ls release/*.rpm 2>/dev/null | head -n1)
[ -n "$deb" ] && [ -n "$rpm" ] || { echo "No .deb/.rpm in release/ - run npm run dist first" >&2; exit 1; }

# The app must still be running after 10 s: it can't reach the made-up
# server, so it should be sitting on its server screen. --no-sandbox only
# because containers run as root, which Chromium's sandbox refuses.
smoke='
set -e
bin="/opt/Arcanum Messenger/arcanum-messenger"
missing=$(ldd "$bin" | grep "not found" || true)
[ -z "$missing" ] || { echo "MISSING LIBRARIES:"; echo "$missing"; exit 1; }
set +e
ARCANUM_SERVER=https://arcanum.invalid timeout 10 xvfb-run -a "$bin" --no-sandbox >/tmp/app.log 2>&1
code=$?
if [ "$code" = 124 ]; then echo "OK: installed, starts and keeps running"; exit 0; fi
echo "App exited early with $code:"; tail -n 20 /tmp/app.log; exit 1
'

result=0

echo "== Ubuntu 24.04: $(basename "$deb")"
docker run --rm -v "$PWD/release:/release:ro" ubuntu:24.04 sh -c "
    export DEBIAN_FRONTEND=noninteractive
    { apt-get update && apt-get install -y /release/$(basename "$deb") xvfb xauth; } >/tmp/install.log 2>&1 \\
        || { echo 'INSTALL FAILED:'; tail -n 20 /tmp/install.log; exit 1; }
    $smoke" || result=1

echo "== Fedora 41: $(basename "$rpm")"
docker run --rm -v "$PWD/release:/release:ro" fedora:41 sh -c "
    dnf install -y /release/$(basename "$rpm") xorg-x11-server-Xvfb xorg-x11-xauth >/tmp/install.log 2>&1 \\
        || { echo 'INSTALL FAILED:'; tail -n 20 /tmp/install.log; exit 1; }
    $smoke" || result=1

exit $result
