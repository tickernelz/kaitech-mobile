# shellcheck shell=bash
hold_server() {
  local login="${E2E_LOGIN:-${E2E_LEASE_LOGIN:-}}" password="${E2E_PASSWORD:-${E2E_LEASE_PASSWORD:-}}" line='' pipes
  [ -n "$login" ] || return 0
  pipes="$(mktemp -d)"
  mkfifo "$pipes/in" "$pipes/out"
  E2E_LOGIN="$login" E2E_PASSWORD="$password" node scripts/e2e-lease.mjs "$1" < "$pipes/in" > "$pipes/out" &
  lease_pid=$!
  exec 8> "$pipes/in" 9< "$pipes/out"
  rm -rf "$pipes"
  read -r line <&9 || true
  case "$line" in
    held* | unleased) ;;
    *)
      release_server
      echo "::error::no E2E lease on $E2E_SERVER, so the flows did not start" >&2
      return 1
      ;;
  esac
}

release_server() {
  [ -n "${lease_pid:-}" ] || return 0
  kill -TERM "$lease_pid" 2> /dev/null || true
  wait "$lease_pid" 2> /dev/null || true
  exec 8>&- 9<&-
  lease_pid=''
}
