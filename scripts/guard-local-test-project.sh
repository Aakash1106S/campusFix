#!/usr/bin/env bash
# Run a single disposable Supabase test project under a memory and cleanup guard.
# Usage: bash scripts/guard-local-test-project.sh CampusFixStabNAME command [args...]
set -Eeuo pipefail
project=${1:-}
shift || true
if [[ ! "$project" =~ ^CampusFixStab[A-Za-z0-9]+$ ]] || (($# == 0)); then
  echo 'Expected an explicit disposable CampusFixStab project and a command.' >&2
  exit 2
fi
available_kib() { awk '/MemAvailable:/ {print $2}' /proc/meminfo; }
if (( $(available_kib) < 3145728 )); then
  echo 'Available memory is below 3 GiB; refusing to start.' >&2
  exit 1
fi
if docker ps --format '{{.Names}}' | awk '/^supabase_/ && $0 !~ /_CampusFix$/ {found=1} END {exit !found}'; then
  echo 'A different or existing temporary Supabase container is running; refusing to start.' >&2
  exit 1
fi
mapfile -t primary_containers < <(docker ps --format '{{.Names}}' | awk '/^supabase_.*_CampusFix$/ {print}')
if [[ "${GITHUB_ACTIONS:-}" == "true" &&
      "${CAMPUSFIX_ISOLATED_CI:-}" == "1" ]]; then
  if ((${#primary_containers[@]} != 0)); then
    echo 'CI requires a fresh isolated Docker environment.' >&2
    exit 1
  fi
  echo 'Using isolated GitHub Actions environment.'
elif ((${#primary_containers[@]} == 0)); then
  echo 'Primary CampusFix containers were not found; refusing to start.' >&2
  exit 1
fi
watchdog=''
child=''
cleanup() {
  trap - EXIT INT TERM
  [[ -z "$watchdog" ]] || kill "$watchdog" 2>/dev/null || true
  if [[ -n "$child" ]]; then
    # Playwright may put its web server in a different process group. Capture
    # descendants before terminating the guarded command so those children do
    # not survive an interrupted or memory-limited test session.
    mapfile -t descendants < <(ps -eo pid=,ppid= | awk -v root="$child" '
      { parent[$1]=$2 }
      END { for (pid in parent) { p=pid; while (p in parent && parent[p] != p) {
        p=parent[p]; if (p==root) { print pid; break }
      } } }')
    kill -- "-$child" 2>/dev/null || true
    if ((${#descendants[@]})); then kill "${descendants[@]}" 2>/dev/null || true; fi
  fi
  mapfile -t containers < <(docker ps --format '{{.Names}}' | awk -v suffix="_${project}" '/^supabase_/ && length($0)>=length(suffix) && substr($0,length($0)-length(suffix)+1)==suffix {print}')
  if ((${#containers[@]})); then docker stop "${containers[@]}" >/dev/null; fi
  echo "Stopped disposable project containers for ${project}; volumes retained."
}
trap cleanup EXIT
trap 'exit 130' INT TERM
parent=$$
(while kill -0 "$parent" 2>/dev/null; do
  if (( $(available_kib) < 3145728 )); then
    echo 'Available memory fell below 3 GiB; stopping the test project.' >&2
    kill -TERM "$parent"
    exit
  fi
  if ((${#primary_containers[@]} > 0)); then
    primary_states=$(docker inspect --format '{{.State.Running}}' "${primary_containers[@]}" 2>/dev/null) || primary_states=unavailable
    if [[ "$primary_states" == *false* || "$primary_states" == *unavailable* ]]; then
      echo 'A previously running primary CampusFix container stopped; stopping the test project.' >&2
      kill -TERM "$parent"
      exit
    fi
  fi
  sleep 2
done) & watchdog=$!
setsid "$@" & child=$!
wait "$child"
child=''
