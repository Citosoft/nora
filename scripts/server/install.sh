#!/bin/sh
# Installs or updates the Nora server for the current user: sh install.sh <nora-server-x.y.z.tar.gz>
# The archive is ready to run, so Node is the only download.
# Everything goes in ~/.nora-server, apart from one systemd user service. Needs no root and opens no public port.
# Nora Desktop runs this over SSH with --from-desktop, shows the "[step] text" lines, and cancels by closing the input.
set -eu
umask 077

NODE_VERSION=v24.24.0
archive=${1:?Usage: install.sh <nora-server archive>}
from_desktop=${2:-}
home="$HOME/.nora-server"
unit="$HOME/.config/systemd/user/nora-server.service"

fail() { echo "nora-server: $1" >&2; exit 1; }
# A desktop that went away must not stop an update halfway, so a line nobody reads is not an error.
trap '' PIPE
step() { echo "[$1] $2" 2>/dev/null || true; }

[ "$(id -u)" -ne 0 ] || fail "Nora cannot run as root. Use the account agents should work as."
[ "$(uname -s)" = Linux ] || fail "Only Linux servers are supported."
[ -f "$archive" ] || fail "$archive was not found."
case "$(uname -m)" in x86_64) arch=x64 ;; aarch64|arm64) arch=arm64 ;; *) fail "$(uname -m) processors are not supported." ;; esac
for loader in /lib/ld-musl-*; do if [ -e "$loader" ]; then fail "Alpine and other musl-based systems are not supported."; fi; done
for tool in curl tar sha256sum systemctl; do command -v "$tool" >/dev/null || fail "$tool is needed on the server. Install it, then try again."; done
XDG_RUNTIME_DIR=${XDG_RUNTIME_DIR:-/run/user/$(id -u)}; export XDG_RUNTIME_DIR
systemctl --user show-environment >/dev/null 2>&1 || fail "This server has no systemd user services, which Nora runs as."
mkdir -p "$home/bin" "$home/releases"

previous=$(readlink "$home/current" 2>/dev/null || true)
download=""
release=""
# A half-built release is worth nothing; the one in use is never touched.
cleanup() {
  if [ -n "$download" ]; then rm -rf "$download"; fi
  if [ -n "$release" ] && [ "$(readlink "$home/current" 2>/dev/null || true)" != "$release" ]; then rm -rf "$release"; fi
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

node="$home/node/$NODE_VERSION"
if [ ! -x "$node/bin/node" ]; then
  step node "Downloading Node $NODE_VERSION"
  download=$(mktemp -d "$home/node-download.XXXXXX")
  file="node-$NODE_VERSION-linux-$arch.tar.gz"
  curl -fsSL "https://nodejs.org/dist/$NODE_VERSION/$file" -o "$download/$file" || fail "Node could not be downloaded from nodejs.org."
  curl -fsSL "https://nodejs.org/dist/$NODE_VERSION/SHASUMS256.txt" -o "$download/sums" || fail "Node could not be downloaded from nodejs.org."
  (cd "$download" && grep " $file\$" sums | sha256sum -c --quiet -) || fail "The Node download did not match its checksum."
  mkdir -p "$home/node" "$download/out"
  tar -xzf "$download/$file" -C "$download/out" --strip-components=1
  mv "$download/out" "$node"
fi
# Only Node itself is used; npm and the C++ headers are over a third of the download.
for part in include lib share bin/npm bin/npx bin/corepack; do rm -rf "${node:?}/$part"; done
PATH="$node/bin:$PATH"; export PATH

# Built beside the running release and switched to only once it works, so a failed update changes nothing.
release="$home/releases/$(date -u +%Y%m%dT%H%M%SZ)"
step unpack "Unpacking Nora"
mkdir "$release"
tar -xzf "$archive" -C "$release"
[ -d "$release/native/linux-$arch" ] || fail "This build of Nora has no server for $arch processors."
cp -R "$release/native/linux-$arch/node_modules/." "$release/node_modules/"
rm -rf "$release/native"
(cd "$release" && node -e 'require("node-pty"); require("sharp"); require("node:sqlite")') || fail "A native module could not be loaded."
node "$release/dist/main/server/cli.js" --help >/dev/null

# Switching restarts the server, which would cut off agents that are working.
if systemctl --user is-active --quiet nora-server; then
  if [ "$from_desktop" = --from-desktop ]; then node "$release/dist/main/server/cli.js" wait-idle --while-open
  else node "$release/dist/main/server/cli.js" wait-idle; fi
fi
step start "Starting Nora"
ln -sfn "$release" "$home/current"

cat > "$home/bin/nora-runtime" <<END
#!/bin/sh
exec "$node/bin/node" "$home/current/dist/main/server/cli.js" "\$@"
END
chmod 700 "$home/bin/nora-runtime"

mkdir -p "$(dirname "$unit")"
cat > "$unit" <<END
[Unit]
Description=Nora server
StartLimitIntervalSec=300
StartLimitBurst=5

[Service]
ExecStart=$home/bin/nora-runtime serve
Restart=on-failure
RestartSec=5
TimeoutStopSec=30
KillMode=mixed
# Agents and what they run count towards this too, so they cannot starve everything else on the machine.
MemoryHigh=60%
MemoryMax=75%
OOMPolicy=continue

[Install]
WantedBy=default.target
END
systemctl --user daemon-reload
systemctl --user enable --quiet nora-server
# A version that kept stopping uses up the starts systemd allows, which would hold back the one replacing it too.
restart() { systemctl --user reset-failed nora-server 2>/dev/null || true; systemctl --user restart nora-server; }
restart

tries=0
until "$home/bin/nora-runtime" status 2>/dev/null; do
  tries=$((tries + 1))
  if [ "$tries" -ge 20 ]; then
    if [ -n "$previous" ] && [ -d "$previous" ]; then
      ln -sfn "$previous" "$home/current"
      restart
      fail "The new version did not start, so the previous one was put back."
    fi
    fail "Nora did not start on the server. See: journalctl --user -u nora-server"
  fi
  sleep 1
done
# The previous release stays for going back; older ones are finished with.
for old in "$home"/releases/*; do
  if [ "$old" != "$release" ] && [ "$old" != "$previous" ]; then rm -rf "$old"; fi
done
# Without lingering, systemd stops the server when its user logs out.
lingers() { [ "$(loginctl show-user "$(id -un)" -p Linger --value 2>/dev/null)" = yes ]; }
lingers || loginctl --no-ask-password enable-linger >/dev/null 2>&1 || true
lingers || step note "Nora will stop when you log out of the server. To keep it running, run this there: sudo loginctl enable-linger $(id -un)"
