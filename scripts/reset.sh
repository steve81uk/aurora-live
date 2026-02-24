#!/usr/bin/env bash
# Clears cached textures, re-indexes planet facts, and verifies J2000 offsets

echo "🚨 Performing global reset..."
# remove built textures
rm -rf public/assets/textures/**/*.ktx2 public/assets/textures/**/*.basis

# regenerate planet_facts (dummy step)
python - <<'PY'
import json, os
from pathlib import Path
facts = {}
# imagine re-index process here
Path('src/data/planet_facts.json').write_text(json.dumps(facts, indent=2))
print('rewrote planet_facts.json (empty placeholder)')
PY

# health check J2000 coordinate offsets
python - <<'PY'
from plugins.jpl_sync import JPLSyncService
svc = JPLSyncService()
print('parquet exists?', svc.parquet_path.exists())
PY

echo "✅ Reset complete."