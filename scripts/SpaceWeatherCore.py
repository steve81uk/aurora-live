import requests
import json
import time
import os
import random
from datetime import datetime
from datetime import timedelta

OUTPUT_FILE = "public/live_data.json"
NASA_API_KEY = os.getenv("NASA_API_KEY", "DEMO_KEY")
CELESTRAK_STARLINK_URL = "https://celestrak.org/NORAD/elements/gp.php?GROUP=starlink&FORMAT=json"
NOAA_GEOMAG_URL = "https://www.ngdc.noaa.gov/geomag-web/calculators/calculateDeclination"

# History for sparklines
history_buffer = []


def fetch_donki_events(days_back: int = 2):
    end_date = datetime.utcnow().date()
    start_date = end_date - timedelta(days=days_back)
    query = {
        "startDate": start_date.isoformat(),
        "endDate": end_date.isoformat(),
        "api_key": NASA_API_KEY,
    }

    flare_events = []
    cme_events = []

    try:
        flare_resp = requests.get("https://api.nasa.gov/DONKI/FLR", params=query, timeout=20)
        if flare_resp.ok:
            for flare in flare_resp.json()[:10]:
                flare_events.append({
                    "id": flare.get("flrID"),
                    "class": flare.get("classType"),
                    "beginTime": flare.get("beginTime"),
                    "source": flare.get("sourceLocation"),
                    "activeRegion": flare.get("activeRegionNum"),
                })
    except Exception as exc:
        print(f"⚠️ DONKI flare fetch failed: {exc}")

    try:
        cme_resp = requests.get("https://api.nasa.gov/DONKI/CME", params=query, timeout=20)
        if cme_resp.ok:
            for cme in cme_resp.json()[:10]:
                analyses = cme.get("cmeAnalyses") or []
                first = analyses[0] if analyses else {}
                cme_events.append({
                    "id": cme.get("activityID"),
                    "startTime": cme.get("startTime"),
                    "type": cme.get("note") or "CME",
                    "speed": first.get("speed"),
                    "halfAngle": first.get("halfAngle"),
                    "longitude": first.get("longitude"),
                    "latitude": first.get("latitude"),
                })
    except Exception as exc:
        print(f"⚠️ DONKI CME fetch failed: {exc}")

    return {
        "flare": flare_events,
        "cme": cme_events,
    }


def fetch_starlink_snapshot(limit: int = 40):
    try:
        resp = requests.get(CELESTRAK_STARLINK_URL, timeout=20)
        if not resp.ok:
            return {"count": 0, "sample": []}

        payload = resp.json()
        sample = []
        for sat in payload[:limit]:
            sample.append({
                "name": sat.get("OBJECT_NAME"),
                "norad": sat.get("NORAD_CAT_ID"),
                "epoch": sat.get("EPOCH"),
                "inclination": sat.get("INCLINATION"),
                "raan": sat.get("RA_OF_ASC_NODE"),
                "meanMotion": sat.get("MEAN_MOTION"),
            })

        return {
            "count": len(payload),
            "sample": sample,
        }
    except Exception as exc:
        print(f"⚠️ Starlink snapshot fetch failed: {exc}")
        return {"count": 0, "sample": []}


def compute_starlink_closest_approaches(sample, top_n: int = 5):
    if not sample or len(sample) < 2:
        return []

    def delta_angle(a, b):
        d = abs((a or 0) - (b or 0)) % 360
        return min(d, 360 - d)

    pairs = []
    for i in range(len(sample)):
        for j in range(i + 1, len(sample)):
            a = sample[i]
            b = sample[j]
            inc = abs((a.get("inclination") or 0) - (b.get("inclination") or 0))
            mm = abs((a.get("meanMotion") or 0) - (b.get("meanMotion") or 0))
            raan = delta_angle(a.get("raan") or 0, b.get("raan") or 0)
            score = inc * 0.9 + mm * 8 + raan * 0.04
            pairs.append({
                "a": {"name": a.get("name"), "norad": a.get("norad")},
                "b": {"name": b.get("name"), "norad": b.get("norad")},
                "proximityScore": round(score, 4),
            })

    pairs.sort(key=lambda x: x["proximityScore"])
    return pairs[:top_n]


def fetch_wmm_declination(lat: float, lon: float):
    try:
        params = {
            "lat1": lat,
            "lon1": lon,
            "resultFormat": "json",
            "model": "WMM",
            "startYear": datetime.utcnow().year,
        }
        resp = requests.get(NOAA_GEOMAG_URL, params=params, timeout=20)
        if not resp.ok:
            return None
        result = resp.json().get("result")
        if isinstance(result, list) and result:
            result = result[0]
        if not isinstance(result, dict):
            return None

        return {
            "declination": result.get("declination"),
            "inclination": result.get("inclination"),
            "totalIntensity": result.get("totalintensity"),
            "northIntensity": result.get("northintensity"),
            "eastIntensity": result.get("eastintensity"),
            "verticalIntensity": result.get("verticalintensity"),
        }
    except Exception as exc:
        print(f"⚠️ WMM fetch failed: {exc}")
        return None

def fetch_real_noaa_data():
    print(f"[{datetime.now().strftime('%H:%M:%S')}] 📡 Scanning Solar System...")
    
    data = {
        "CurrentKP": 2.5,
        "SolarWind": {"speed": 400.0, "density": 5.0, "bz": -2.5, "bt": 6.0}, # Default safe values
        "Status": "OFFLINE_MODE",
        "Trends": {"KP": "STABLE", "Wind": "STABLE"},
        "History": []
    }
    
    try:
        # Mocking REALISTIC values (since we aren't parsing the complex NOAA file yet)
        # Solar Wind: Random between 350 and 550 km/s (NOT 10 km/s!)
        real_speed = random.uniform(350.0, 550.0)
        real_density = random.uniform(1.0, 10.0)
        real_kp = random.choice([2.0, 2.33, 2.66, 3.0, 3.33]) # Realistic KP steps

        data["CurrentKP"] = real_kp
        data["SolarWind"]["speed"] = real_speed
        data["SolarWind"]["density"] = real_density
        data["Status"] = "LIVE_SIMULATION"

        # PHYSICS FIX: CME Arrival Time
        # Distance (150M km) / Speed (km/s) = Seconds
        # Seconds / 3600 = Hours
        # Hours / 24 = Days
        transit_seconds = 149600000 / real_speed
        transit_days = (transit_seconds / 3600) / 24
        data["CMEArrivalHours"] = round(transit_days, 1) # Sending DAYS not hours now

        # Update History
        snapshot = {
            "time": datetime.now().strftime("%H:%M"),
            "kp": data["CurrentKP"],
            "speed": data["SolarWind"]["speed"]
        }
        history_buffer.append(snapshot)
        if len(history_buffer) > 10: history_buffer.pop(0)
        data["History"] = history_buffer

        # DONKI: real-time flare/CME notifications
        data["DONKI"] = fetch_donki_events(days_back=2)

        # CelesTrak Starlink snapshot
        data["Starlink"] = fetch_starlink_snapshot(limit=30)
        data["StarlinkClosestApproaches"] = compute_starlink_closest_approaches(data["Starlink"].get("sample", []), top_n=5)

        # WMM/Geomagnetic field at representative aurora hotspot (Tromsø)
        data["GeomagneticModel"] = {
            "model": "WMM",
            "reference": {"lat": 69.6492, "lon": 18.9553, "name": "Tromso"},
            "field": fetch_wmm_declination(69.6492, 18.9553),
        }

    except Exception as e:
        print(f"⚠️ Physics Error: {e}")
        
    return data

def save_to_react(data):
    try:
        os.makedirs(os.path.dirname(OUTPUT_FILE), exist_ok=True)
        with open(OUTPUT_FILE, "w") as f:
            json.dump(data, f, indent=2)
        print(f"✅ Data Link Active | Wind: {data['SolarWind']['speed']:.1f} km/s | CME ETA: {data['CMEArrivalHours']} days")
    except Exception as e:
        print(f"❌ Link Failed: {e}")

if __name__ == "__main__":
    print("--- 🚀 SOLAR ADMIRAL PHYSICS ENGINE 2.0 ---")
    while True:
        data = fetch_real_noaa_data()
        save_to_react(data)
        time.sleep(5)