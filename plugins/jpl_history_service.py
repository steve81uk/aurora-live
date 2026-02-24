"""Service that combines HistoryEngine with JPLSync to periodically dump
vector snapshots into a JSON file for easy archival and consumption.
"""
import time
import json
from datetime import datetime
import pandas as pd
from plugins.history_engine import HistoryEngine
from plugins.jpl_sync import JPLSyncService

class JPLHistoryService:
    def __init__(self, history: HistoryEngine, sync: JPLSyncService, output_file: str = 'jpl_history.json'):
        self.history = history
        self.sync = sync
        self.output_file = output_file

    def run(self):
        # call once per hour
        while True:
            # fetch latest vectors from parquet
            try:
                df = self.sync.fetch_vectors(
                    start=(datetime.utcnow() - pd.Timedelta(hours=1)).isoformat(),
                    stop=(datetime.utcnow() + pd.Timedelta(hours=1)).isoformat(),
                    step='1h'
                )
                # convert to dicts
                records = df.to_dict(orient='records')
                # record into history engine
                self.history.record({'jpl_vectors': records, 'timestamp': datetime.utcnow().isoformat()})
                # also dump to JSON for other services
                with open(self.output_file, 'w') as f:
                    json.dump(records, f, default=str)
                print('[JPLHistory] saved', len(records), 'entries')
            except Exception as e:
                print('JPLHistory error', e)
            time.sleep(3600)

if __name__ == '__main__':
    hist = HistoryEngine(maxlen=10000)
    sync = JPLSyncService()
    svc = JPLHistoryService(hist, sync)
    svc.run()
