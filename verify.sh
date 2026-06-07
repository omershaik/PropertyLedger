#!/usr/bin/env bash
#
# verify.sh — run the full PropertyLedger workspace verification on macOS.
#
#   $ cd ~/Desktop/PropertyLedger
#   $ bash verify.sh
#
# Each step's output is teed to a log file under /tmp/pl-verify-logs/.
# On failure, the tail of every failed step is reprinted in the final summary
# so the whole diagnostic comes out in one read.

set -uo pipefail

cd "$(dirname "$0")"

readonly RESET="\033[0m"
readonly BOLD="\033[1m"
readonly RED="\033[31m"
readonly GREEN="\033[32m"
readonly YELLOW="\033[33m"
readonly DIM="\033[2m"

readonly LOG_DIR="/tmp/pl-verify-logs"
mkdir -p "$LOG_DIR"
rm -f "$LOG_DIR"/*.log

PNPM="${PNPM:-npx -y pnpm@10}"

declare -a STEPS=()
declare -a STATUSES=()
declare -a NOTES=()
declare -a LOGS=()

step() {
  local name="$1"; shift
  local slug
  slug=$(echo "$name" | tr -c 'a-zA-Z0-9' '-' | tr -s '-' | sed 's/^-//;s/-$//')
  local log="$LOG_DIR/$slug.log"
  echo
  echo -e "${BOLD}── ${name} ──${RESET}"
  echo -e "${DIM}\$ $*${RESET}"
  if "$@" 2>&1 | tee "$log"; then
    STEPS+=("$name"); STATUSES+=("PASS"); NOTES+=(""); LOGS+=("$log")
  else
    local code=${PIPESTATUS[0]}
    STEPS+=("$name"); STATUSES+=("FAIL"); NOTES+=("exit $code"); LOGS+=("$log")
  fi
}

if compgen -G "_tmp_*" > /dev/null; then
  echo -e "${YELLOW}Removing stray sandbox temp files…${RESET}"
  rm -f _tmp_* || true
fi

# Self-heal: remove only TRULY-BROKEN symlinks (target doesn't exist).
# Hand-created relative symlinks that happen to resolve are left alone —
# they're functionally identical to pnpm-managed ones for the consumer.
broken=$(find apps packages -path '*/node_modules/*' -type l ! -exec test -e {} \; -print 2>/dev/null)
if [[ -n "$broken" ]]; then
  echo -e "${YELLOW}Removing broken symlinks under node_modules:${RESET}"
  echo "$broken" | sed 's/^/  /'
  echo "$broken" | xargs rm -f
fi

echo -e "${BOLD}Toolchain${RESET}"
node --version || true
echo -n "pnpm (via npx pnpm@10): "
$PNPM --version || { echo -e "${RED}Could not invoke pnpm via npx. Is npm installed?${RESET}"; exit 1; }

# Disk-space sanity check. ENOSPC mid-run is the worst failure mode — fail
# fast with an actionable message instead.
avail_kb=$(df -Pk . | awk 'NR==2 {print $4}')
if [[ -n "$avail_kb" && "$avail_kb" -lt 524288 ]]; then
  avail_mb=$((avail_kb / 1024))
  echo -e "${RED}WARNING: only ${avail_mb} MiB free on this volume.${RESET}"
  echo -e "${RED}Free at least 500 MiB before running a full install + test pass.${RESET}"
fi

step "pnpm install"   $PNPM install

# Sanity check: every workspace dep must be reachable. If any is missing,
# pnpm's .modules.yaml says "all installed" but reality disagrees. The
# documented escape hatch is to remove .modules.yaml and reinstall.
echo
echo -e "${BOLD}── workspace link sanity check ──${RESET}"
missing_links=()
for pkg_json in apps/*/package.json packages/*/package.json; do
  pkg_dir=$(dirname "$pkg_json")
  ws_deps=$(grep -oE '"@propertyledger/[a-z-]+":\s*"workspace:\*"' "$pkg_json" | sed 's/":.*//;s/"//g' || true)
  for dep in $ws_deps; do
    if [[ ! -e "${pkg_dir}/node_modules/${dep}/package.json" ]]; then
      missing_links+=("${pkg_dir}/node_modules/${dep}")
    fi
  done
done

if (( ${#missing_links[@]} > 0 )); then
  echo -e "${YELLOW}Workspace symlinks missing — nuking node_modules and reinstalling:${RESET}"
  printf '  %s\n' "${missing_links[@]}"
  echo
  echo -e "${DIM}Removing all node_modules trees…${RESET}"
  rm -rf node_modules
  for d in apps/* packages/*; do
    [[ -d "$d/node_modules" ]] && rm -rf "$d/node_modules"
  done
  step "pnpm install (clean)" $PNPM install
else
  echo -e "${GREEN}All workspace symlinks present.${RESET}"
fi
step "pnpm typecheck" $PNPM typecheck
step "pnpm test"      $PNPM test
step "core coverage"  $PNPM --filter @propertyledger/core exec vitest run --coverage
step "ulpin coverage" $PNPM --filter @propertyledger/ulpin exec vitest run --coverage

echo
echo -e "${BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RESET}"
echo -e "${BOLD}Verification summary${RESET}"
echo -e "${BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RESET}"

failures=0
for i in "${!STEPS[@]}"; do
  name="${STEPS[$i]}"; status="${STATUSES[$i]}"; note="${NOTES[$i]}"
  if [[ "$status" == "PASS" ]]; then
    printf "  ${GREEN}%-12s${RESET}  %s\n" "$status" "$name"
  else
    printf "  ${RED}%-12s${RESET}  %s ${DIM}(%s)${RESET}\n" "$status" "$name" "$note"
    failures=$((failures + 1))
  fi
done

# Reprint failures inline.
if (( failures > 0 )); then
  echo
  echo -e "${BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RESET}"
  echo -e "${BOLD}Failure details${RESET}"
  echo -e "${BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RESET}"
  for i in "${!STEPS[@]}"; do
    if [[ "${STATUSES[$i]}" == "FAIL" ]]; then
      echo
      echo -e "${RED}── ${STEPS[$i]} (last 60 lines of output) ──${RESET}"
      tail -n 60 "${LOGS[$i]}"
    fi
  done
fi

echo
if (( failures == 0 )); then
  echo -e "${GREEN}${BOLD}All checks passed.${RESET}"
  exit 0
else
  echo -e "${RED}${BOLD}${failures} check(s) failed.${RESET}"
  echo -e "${DIM}Full logs in $LOG_DIR/${RESET}"
  exit 1
fi
