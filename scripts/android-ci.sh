#!/usr/bin/env bash
set -euo pipefail

log=$(mktemp)
trap 'rm -f "$log"' EXIT
for delay in 10 30 0; do
  if "$@" 2>&1 | tee "$log"; then
    exit 0
  else
    status=$?
  fi

  if [[ "$delay" -eq 0 ]] || ! grep -Fq 'Received status code 429 from server' "$log"; then
    exit "$status"
  fi
  echo "::warning::Gradle dependency resolution was rate-limited. Retrying in ${delay}s."
  sleep "$delay"
done
