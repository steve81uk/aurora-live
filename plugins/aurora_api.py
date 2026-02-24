"""FastAPI service to convert latest NOAA Ovation aurora text file to GeoJSON."""
from fastapi import FastAPI, HTTPException
import requests
import csv
import json
from typing import List, Dict

app = FastAPI(title="Aurora GeoJSON Converter")

NOAA_OVATION_URL = "https://services.swpc.noaa.gov/text/ovation/ovation_aurora_latest.txt"

@app.get("/aurora.geojson")
def get_aurora_geojson():
    try:
        resp = requests.get(NOAA_OVATION_URL, timeout=10)
        resp.raise_for_status()
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"failed to fetch ovation file: {e}")

    lines = resp.text.strip().splitlines()
    # file typically has lat lon pairs separated by spaces
    coords = []
    for line in lines:
        parts = line.split()
        if len(parts) >= 2:
            try:
                lat = float(parts[0])
                lon = float(parts[1])
                coords.append([lon, lat])
            except ValueError:
                continue
    geojson = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "properties": {},
                "geometry": {
                    "type": "LineString",
                    "coordinates": coords
                }
            }
        ]
    }
    return geojson

# Run this quickly via: uvicorn plugins.aurora_api:app --reload
