#!/bin/sh
# Adds this machine to a Nora account, installing the Nora server first if needed: sh setup-nora-server.sh [options]
# The server also carries this script and updates itself with it.
# The one-time code from Nora is read from the input, so it never shows in the process list or shell history.
#   --check     Only look at this machine, printing "[key] value" lines
#   --detach    Carry on in the background once the checks pass, so the caller may disconnect (used by the phone app)
#   --update    Only bring the installed server up to the latest release; needs no code
#   --relink    If this machine is already linked, unlink it first
#   --service   Account service to join
#   --releases  Where the server package is published
# Published with each release beside the package. Run as root it makes a separate account for Nora, without sudo.
set -eu
umask 077

service=https://remote-api.withnora.run
releases=https://github.com/Citosoft/nora/releases
account=nora
account_note="Nora server"
unit=nora-server-setup
mode=run
relink=""
code=""
work=""

say() { echo "[$1] $2"; }
# Once there is a code, the person is watching from another device and sees this there.
fail() {
  echo "nora-server: $1" >&2
  if [ -n "$code" ]; then
    message=$(printf %s "$1" | tr -d '"\\' | tr -cd '[:print:]' | cut -c1-300)
    post "{\"kind\":\"failed\",\"message\":\"$message\"}" >/dev/null || true
  fi
  exit 1
}
# Prints the answer's status. The code goes through the input, as anyone on the machine can read a command's arguments.
post() {
  printf '{"code":"%s","report":%s}' "$code" "$1" |
    curl -sS --max-time 20 -o /dev/null -w '%{http_code}' -H 'Content-Type: application/json' --data-binary @- "$service/v1/server-setups/report" 2>/dev/null
}
step() {
  say "$1" "$2"
  if [ -z "$code" ]; then return; fi
  # Anything but a clear refusal is worth carrying on through.
  if [ "$(post "{\"kind\":\"step\",\"step\":\"$1\"}" || true)" = 403 ]; then
    code=""
    fail "This setup was cancelled or ran out of time. Start again from Nora."
  fi
}

needs() { for tool in "$@"; do command -v "$tool" >/dev/null || fail "$tool is needed on the server. Install it, then try again."; done; }
lingers() { [ "$(loginctl show-user "$1" -p Linger --value 2>/dev/null)" = yes ]; }
runtime() { "$HOME/.nora-server/bin/nora-runtime" "$@"; }
# An older server has to be updated before it can use a code.
can_pair() { runtime identity >/dev/null 2>&1 && runtime --help | grep -q '^  pair '; }

### As root: everything happens in an account of its own, because agents must not have the whole machine.

account_exists() { id "$account" >/dev/null 2>&1; }
# Someone's own account may have this name, and its files are not Nora's to use.
check_account() {
  if account_exists && [ "$(getent passwd "$account" | cut -d: -f5)" != "$account_note" ]; then
    fail "This server already has an account named $account. Sign in as the account Nora should use instead of root."
  fi
}
# A root shell must not write into or run from a folder agents control, so the other account does both itself.
as_account() {
  home=$(getent passwd "$account" | cut -d: -f6)
  (cd / && runuser -u "$account" -- env -i HOME="$home" USER="$account" LOGNAME="$account" SHELL=/bin/bash PATH="$PATH" \
    XDG_RUNTIME_DIR="/run/user/$(id -u "$account")" ${https_proxy:+"https_proxy=$https_proxy"} "$@")
}
run_as_account() {
  check_account
  if [ "$mode" = check ]; then
    say account "$account"
    if ! account_exists; then return; fi
  else
    if ! account_exists; then
      needs useradd
      useradd --create-home --shell /bin/bash --comment "$account_note" "$account" || fail "An account for Nora could not be created."
    fi
    loginctl enable-linger "$account" || fail "Nora's account could not be set to stay running."
    tries=0
    until as_account systemctl --user show-environment >/dev/null 2>&1; do
      tries=$((tries + 1))
      [ "$tries" -lt 20 ] || fail "This server has no systemd user services, which Nora runs as."
      sleep 1
    done
  fi
  as_account sh -c 'umask 077; mkdir -p "$HOME/.nora-server" && cat > "$HOME/.nora-server/setup.sh.new" && mv "$HOME/.nora-server/setup.sh.new" "$HOME/.nora-server/setup.sh"' < "$0"
  case "$mode" in check) option=--check ;; detach) option=--detach ;; *) option="" ;; esac
  printf '%s\n' "$code" | as_account sh "$home/.nora-server/setup.sh" $option $relink --service "$service" --releases "$releases"
}

### As the account Nora runs in

check_machine() {
  identity=$(runtime identity 2>/dev/null || true)
  if [ -n "$identity" ]; then say server "$identity"; fi
  if ! lingers "$(id -un)"; then say linger "$(id -un)"; fi
}

# Without this the server, and this setup, would stop as soon as the person's connection closes.
stay_running() {
  user=$(id -un)
  lingers "$user" || loginctl --no-ask-password enable-linger >/dev/null 2>&1 || true
  lingers "$user" || sudo -n loginctl enable-linger "$user" >/dev/null 2>&1 || true
  lingers "$user" || fail "Nora would stop when you log out of this server. Run this there first: sudo loginctl enable-linger $user"
}

detach() {
  home="$HOME/.nora-server"
  mkdir -p "$home"
  if ! [ "$0" -ef "$home/setup.sh" ]; then cp "$0" "$home/setup.sh.new" && mv "$home/setup.sh.new" "$home/setup.sh"; fi
  # A setup started again replaces the one before it, whose code may have been cancelled.
  systemctl --user stop "$unit" 2>/dev/null || true
  systemctl --user reset-failed "$unit" 2>/dev/null || true
  printf '%s\n' "$code" > "$home/setup-code"
  systemd-run --user --quiet --collect --unit="$unit" ${https_proxy:+--setenv=https_proxy="$https_proxy"} \
    sh -c 'exec sh "$1/setup.sh" --job $2 --service "$3" --releases "$4" < "$1/setup-code"' sh "$home" "$relink" "$service" "$releases" ||
    { rm -f "$home/setup-code"; fail "The setup could not be started."; }
  say started "$unit"
}

install_server() {
  step downloading "Downloading Nora"
  work=$(mktemp -d "$HOME/.nora-server/setup.XXXXXX")
  failed="Nora could not be downloaded from $(printf %s "$releases" | cut -d/ -f3)."
  # One line, "<sha256>  nora-server-x.y.z.tar.gz". The package then comes from that very version, even during a release.
  curl -fsSL "$releases/latest/download/nora-server.sha256" -o "$work/sums" || fail "$failed"
  package=$(cut -c67- "$work/sums")
  version=${package#nora-server-}; version=${version%.tar.gz}
  case "$version" in ''|*[!0-9A-Za-z.-]*) fail "$failed" ;; esac
  curl -fsSL "$releases/download/v$version/$package" -o "$work/$package" || fail "$failed"
  (cd "$work" && sha256sum -c --quiet sums) >/dev/null 2>&1 || fail "The Nora download did not match its checksum."
  step installing "Installing Nora $version"
  tar -xzf "$work/$package" -C "$work" ./install.sh
  if ! sh "$work/install.sh" "$work/$package" 2>"$work/errors"; then
    cat "$work/errors" >&2
    fail "$(sed -n 's/^nora-server: //p' "$work/errors" | tail -n 1 | grep . || echo "Nora could not be installed on the server.")"
  fi
}

join_account() {
  can_pair || install_server
  step starting "Connecting the server to your account"
  if [ -n "$relink" ]; then runtime unlink >/dev/null 2>&1 || true; fi
  # Its last line says what went wrong; the ones before it are details for the log.
  if ! message=$(printf '%s\n' "$code" | runtime pair --service "$service" 2>&1); then echo "$message" >&2; fail "$(echo "$message" | tail -n 1)"; fi
  say linked "$(echo "$message" | tail -n 1)"
}

main() {
  while [ $# -gt 0 ]; do
    case "$1" in
      --check) mode=check ;;
      --detach) mode=detach ;;
      # Started by --detach, which has made the checks.
      --job) mode=job ;;
      --update) mode=update ;;
      --relink) relink=--relink ;;
      --service|--releases)
        # Plain HTTP only for trying this out against something on the same machine.
        case "${2:-}" in https://*|http://127.0.0.1:*) ;; *) fail "$1 needs an https address." ;; esac
        if [ "$1" = --service ]; then service=$2; else releases=$2; fi
        shift ;;
      *) fail "Unknown option: $1" ;;
    esac
    shift
  done
  [ "$(uname -s)" = Linux ] || fail "Only Linux servers are supported."
  [ -d /run/systemd/system ] || fail "This server does not use systemd, which Nora needs."
  needs curl tar sha256sum loginctl systemctl
  if [ "$mode" != check ] && [ "$mode" != update ]; then
    if [ -t 0 ]; then printf 'Setup code from Nora: '; fi
    read -r given || true
    case "$given" in ''|*[!A-Za-z0-9_.-]*) fail "That is not a setup code. Copy it again from Nora." ;; esac
    code=$given
  fi
  if [ "$mode" = job ]; then rm -f "$HOME/.nora-server/setup-code"; fi
  if [ "$(id -u)" -eq 0 ]; then
    [ "$mode" != update ] || fail "Update Nora as the account it runs in."
    run_as_account
    return
  fi
  XDG_RUNTIME_DIR=${XDG_RUNTIME_DIR:-/run/user/$(id -u)}; export XDG_RUNTIME_DIR
  case "$mode" in
    check) check_machine ;;
    detach) stay_running; detach ;;
    run) stay_running; mkdir -p "$HOME/.nora-server"; join_account ;;
    job) join_account ;;
    update) install_server ;;
  esac
}

trap 'if [ -n "$work" ]; then rm -rf "$work"; fi' EXIT
trap 'exit 1' HUP INT TERM
# Last, so that a script cut short while downloading does nothing.
main "$@"
