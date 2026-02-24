"""HistoryEngine plugin for Aurora CLI.

Keeps a rolling archive of simulation states and provides lookup APIs.
"""

from collections import deque
from datetime import datetime
from typing import Any, Deque, Dict

import sqlite3
import pandas as pd
from pathlib import Path

class HistoryEngine:
    def __init__(self, maxlen: int = 1000, db_path: str = "history.parquet"):
        # in-memory buffer for quick access
        self._history: Deque[Dict[str, Any]] = deque(maxlen=maxlen)
        self.db_path = Path(db_path)
        # ensure file exists
        if not self.db_path.exists():
            pd.DataFrame(columns=["timestamp", "state"]).to_parquet(self.db_path)

    def record(self, state: Dict[str, Any]) -> None:
        entry = {"timestamp": datetime.utcnow(), "state": state}
        self._history.append(entry)
        # append to parquet on disk for persistence
        df = pd.DataFrame([entry])
        df.to_parquet(self.db_path, append=True)

    def query(self, start: datetime = None, end: datetime = None):
        # read from disk first then filter
        df = pd.read_parquet(self.db_path)
        if start is not None:
            df = df[df["timestamp"] >= start]
        if end is not None:
            df = df[df["timestamp"] <= end]
        for _, row in df.iterrows():
            yield {"timestamp": row["timestamp"], "state": row["state"]}

    def latest(self):
        return self._history[-1] if self._history else None

    def clear(self):
        self._history.clear()
        self.db_path.unlink(missing_ok=True)
        pd.DataFrame(columns=["timestamp", "state"]).to_parquet(self.db_path)