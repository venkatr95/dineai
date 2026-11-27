#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

# Cron can invoke this every day. The Python job itself only runs each city
# when its last successful scan is >= 60 days old. This is safer than using
# a cron expression such as */60, which does NOT mean every 60 days.
exec python -m food_directory.refresh
