"""Simple JPL Horizons synchronizer for Aurora.

Fetches J2000 state vectors for specified solar system bodies using astroquery
and persists them to parquet/JSON files. Intended to run as a background service
or via CLI scheduling.  Also exposes a utility to generate extremely long-term
orbit archives (50k-year steps) for research.
"""

from astroquery.jplhorizons import Horizons
import pandas as pd
from datetime import datetime, timedelta
import time
import os
import json
from pathlib import Path

class JPLSyncService:
    def __init__(self,
                 bodies=None,
                 output_dir: str = "public",
                 parquet_filename: str = "jpl_vectors.parquet",
                 json_filename: str = "jpl_vectors.json"):
        # default to major planets
        self.bodies = bodies or ["Mercury", "Venus", "Earth", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune"]
        self.output_dir = Path(output_dir)
        self.output_dir.mkdir(parents=True, exist_ok=True)
        self.parquet_path = self.output_dir / parquet_filename
        self.json_path = self.output_dir / json_filename

        self.body_targets = {
            "Mercury": {"id": "199", "id_type": "majorbody"},
            "Venus": {"id": "299", "id_type": "majorbody"},
            "Earth": {"id": "399", "id_type": "majorbody"},
            "Mars": {"id": "499", "id_type": "majorbody"},
            "Jupiter": {"id": "599", "id_type": "majorbody"},
            "Saturn": {"id": "699", "id_type": "majorbody"},
            "Uranus": {"id": "799", "id_type": "majorbody"},
            "Neptune": {"id": "899", "id_type": "majorbody"},
        }

    def fetch_vectors(self, start: str, stop: str, step: str = "1d") -> pd.DataFrame:
        frames = []
        for body in self.bodies:
            target = self.body_targets.get(body, {"id": body, "id_type": None})
            obj = Horizons(
                id=target["id"],
                id_type=target.get("id_type"),
                location="@sun",
                epochs={"start": start, "stop": stop, "step": step}
            )
            vec = obj.vectors(refplane="ecliptic")
            df = vec.to_pandas()
            df["body"] = body
            frames.append(df)
        return pd.concat(frames, ignore_index=True)

    def save_hourly(self):
        """Run continuously, updating the local store once per hour."""
        while True:
            now = datetime.utcnow()
            start = (now - timedelta(days=1)).isoformat()
            stop = (now + timedelta(days=1)).isoformat()
            df = self.fetch_vectors(start, stop, step="1h")
            df.to_parquet(self.parquet_path, index=False)
            # also export as JSON for easy frontend consumption
            df[['body','x','y','z','datetime_str']].to_json(self.json_path, orient='records', date_format='iso')
            print(f"[JPLSync] saved {len(df)} records at {datetime.utcnow().isoformat()}")
            time.sleep(3600)

    def export_longterm(self,
                        start_year: int = -250_000_000,
                        end_year: int = 10_000,
                        step_years: int = 50_000,
                        output_file: str = "longterm_orbits.parquet"):
        """Query Horizons for a very long time range at coarse intervals.
        Useful for training orbits / Kepler analysis.
        """
        records = []
        for year in range(start_year, end_year + 1, step_years):
            epoch = f"{year}-01-01"
            try:
                df = self.fetch_vectors(epoch, epoch, step="1d")
                df['epoch_year'] = year
                records.append(df)
                print(f"fetched epoch {year}")
            except Exception as e:
                print(f"failed at epoch {year}: {e}")
        if records:
            pd.concat(records, ignore_index=True).to_parquet(self.output_dir / output_file)


# small command‑line driver
if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description="JPL Horizons sync utility")
    parser.add_argument('--once', action='store_true', help='Fetch a single batch and exit')
    parser.add_argument('--start', type=str, help='start ISO date', default=None)
    parser.add_argument('--stop', type=str, help='stop ISO date', default=None)
    parser.add_argument('--longterm', action='store_true', help='Generate longterm archive and exit')
    args = parser.parse_args()

    svc = JPLSyncService()
    if args.longterm:
        svc.export_longterm()
    else:
        if args.once:
            s = args.start or (datetime.utcnow() - timedelta(days=1)).isoformat()
            e = args.stop or (datetime.utcnow() + timedelta(days=1)).isoformat()
            svc.fetch_vectors(s, e, step="1h").to_parquet(svc.parquet_path, index=False)
            svc.fetch_vectors(s, e, step="1h")[['body','x','y','z','datetime_str']].to_json(svc.json_path, orient='records', date_format='iso')
        else:
            svc.save_hourly()
