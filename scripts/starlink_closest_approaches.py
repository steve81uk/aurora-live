"""
Estimate 5 closest satellite-to-satellite Starlink approaches from CelesTrak GP data.

This script uses a lightweight orbital-feature distance proxy (inclination, RAAN,
mean motion, and epoch proximity) to rank probable close approaches when full
SGP4 propagation is not available.
"""

from __future__ import annotations

import json
import math
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import List, Tuple

import requests

CELESTRAK_STARLINK_URL = "https://celestrak.org/NORAD/elements/gp.php?GROUP=starlink&FORMAT=json"
OUTPUT_PATH = Path("public/starlink_closest_approaches.json")


@dataclass
class StarlinkSat:
    name: str
    norad: int
    epoch: datetime
    inclination: float
    raan: float
    mean_motion: float


def parse_epoch(value: str) -> datetime:
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except Exception:
        return datetime.utcnow()


def fetch_starlink(limit: int = 200) -> List[StarlinkSat]:
    resp = requests.get(CELESTRAK_STARLINK_URL, timeout=25)
    resp.raise_for_status()
    payload = resp.json()
    sats: List[StarlinkSat] = []

    for raw in payload[:limit]:
        try:
            sats.append(
                StarlinkSat(
                    name=raw.get("OBJECT_NAME", "STARLINK"),
                    norad=int(raw.get("NORAD_CAT_ID", 0)),
                    epoch=parse_epoch(raw.get("EPOCH", "")),
                    inclination=float(raw.get("INCLINATION", 0.0)),
                    raan=float(raw.get("RA_OF_ASC_NODE", 0.0)),
                    mean_motion=float(raw.get("MEAN_MOTION", 0.0)),
                )
            )
        except Exception:
            continue

    return sats


def angular_delta_deg(a: float, b: float) -> float:
    d = abs(a - b) % 360.0
    return min(d, 360.0 - d)


def proximity_score(a: StarlinkSat, b: StarlinkSat) -> float:
    d_inc = abs(a.inclination - b.inclination)
    d_raan = angular_delta_deg(a.raan, b.raan)
    d_mm = abs(a.mean_motion - b.mean_motion)
    d_t = abs((a.epoch - b.epoch).total_seconds()) / 3600.0

    # lower is closer
    return d_inc * 0.9 + d_raan * 0.04 + d_mm * 8.0 + d_t * 0.02


def closest_approaches(sats: List[StarlinkSat], top_n: int = 5) -> List[dict]:
    pairs: List[Tuple[float, StarlinkSat, StarlinkSat]] = []
    n = len(sats)
    for i in range(n):
        for j in range(i + 1, n):
            score = proximity_score(sats[i], sats[j])
            pairs.append((score, sats[i], sats[j]))

    pairs.sort(key=lambda x: x[0])
    selected = pairs[:top_n]

    results = []
    for score, a, b in selected:
        results.append(
            {
                "satA": {"name": a.name, "norad": a.norad},
                "satB": {"name": b.name, "norad": b.norad},
                "proximityScore": round(score, 4),
                "relativeRisk": "HIGH" if score < 1.5 else "MEDIUM" if score < 3.0 else "LOW",
            }
        )
    return results


def main() -> None:
    sats = fetch_starlink(limit=200)
    results = closest_approaches(sats, top_n=5)
    payload = {
        "generatedAt": datetime.utcnow().isoformat() + "Z",
        "method": "orbital-feature-proxy",
        "count": len(results),
        "approaches": results,
    }

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"✅ Wrote {OUTPUT_PATH} with {len(results)} closest approaches")


if __name__ == "__main__":
    main()
