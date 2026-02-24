#!/usr/bin/env bash
# start background services: JPL sync + history, JPLSync hourly

# ensure Python path
PY="C:/Program Files/Python311/python.exe"

# start sync in background
"$PY" -u plugins/jpl_sync.py --once &
SYNC_PID=$!

# start history service in background
"$PY" -u plugins/jpl_history_service.py &
HIST_PID=$!

echo "Started JPL sync pid $SYNC_PID and history pid $HIST_PID"

echo "(Run as cron: */1 * * * * cd /path/to/aurora-live && ./scripts/run_services.sh)"
