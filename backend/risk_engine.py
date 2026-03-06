"""
VoyageRisk AI - Risk Engine
Calculates voyage risk scores using environmental, operational, and maritime data.
"""

import math
import numpy as np
from typing import List, Dict, Tuple

# ───────────────────────── Risk Zone Definitions ─────────────────────────

STORM_ZONES = [
    {"id": "sz_1", "name": "Arabian Sea Cyclone Belt", "center": [15.0, 65.0], "radius": 15.0, "severity": 0.75, "description": "Active cyclone formation area during monsoon season"},
    {"id": "sz_2", "name": "Bay of Bengal Storm Zone", "center": [14.0, 88.0], "radius": 12.0, "severity": 0.80, "description": "Frequent tropical cyclones May-November"},
    {"id": "sz_3", "name": "Western Pacific Typhoon Belt", "center": [20.0, 135.0], "radius": 18.0, "severity": 0.85, "description": "Most active tropical cyclone basin globally"},
    {"id": "sz_4", "name": "North Atlantic Hurricane Zone", "center": [25.0, -65.0], "radius": 20.0, "severity": 0.70, "description": "Hurricane season June-November"},
    {"id": "sz_5", "name": "Southern Indian Ocean Storm", "center": [-15.0, 75.0], "radius": 12.0, "severity": 0.65, "description": "Tropical cyclone activity during southern summer"},
    {"id": "sz_6", "name": "Mediterranean Winter Storms", "center": [36.0, 18.0], "radius": 10.0, "severity": 0.45, "description": "Winter gale conditions in Mediterranean Sea"},
    {"id": "sz_7", "name": "North Pacific Storm Track", "center": [42.0, -160.0], "radius": 18.0, "severity": 0.60, "description": "Persistent storm track across North Pacific"},
    {"id": "sz_8", "name": "Indian Ocean Monsoon Zone", "center": [5.0, 78.0], "radius": 14.0, "severity": 0.70, "description": "Monsoon-driven storms across Indian Ocean shipping lanes"},
]

PIRACY_ZONES = [
    {"id": "pz_1", "name": "Gulf of Aden", "center": [12.5, 47.0], "radius": 10.0, "severity": 0.90, "description": "High piracy risk corridor near Somalia"},
    {"id": "pz_2", "name": "Strait of Malacca", "center": [2.5, 101.5], "radius": 6.0, "severity": 0.65, "description": "Robbery and piracy in narrow shipping lanes"},
    {"id": "pz_3", "name": "Gulf of Guinea", "center": [4.0, 3.0], "radius": 8.0, "severity": 0.85, "description": "Most dangerous piracy zone globally"},
    {"id": "pz_4", "name": "Sulu-Celebes Sea", "center": [6.0, 122.0], "radius": 6.0, "severity": 0.70, "description": "Kidnapping and armed robbery incidents"},
    {"id": "pz_5", "name": "Bangladesh Coast", "center": [21.5, 90.0], "radius": 5.0, "severity": 0.50, "description": "Petty piracy and theft at anchorage"},
    {"id": "pz_6", "name": "Red Sea / Bab el-Mandeb", "center": [13.5, 42.5], "radius": 7.0, "severity": 0.80, "description": "Houthi attacks and maritime security threats"},
    {"id": "pz_7", "name": "Somali Basin", "center": [8.0, 55.0], "radius": 12.0, "severity": 0.75, "description": "Extended piracy risk area in western Indian Ocean"},
]

CONGESTION_ZONES = [
    {"id": "cz_1", "name": "Singapore Strait", "center": [1.25, 103.85], "radius": 5.0, "severity": 0.85, "description": "World's busiest shipping lane - 100,000+ vessels/year"},
    {"id": "cz_2", "name": "Suez Canal", "center": [30.5, 32.3], "radius": 4.0, "severity": 0.80, "description": "Critical chokepoint with frequent delays"},
    {"id": "cz_3", "name": "Strait of Hormuz", "center": [26.5, 56.3], "radius": 5.0, "severity": 0.75, "description": "Critical oil shipping bottleneck"},
    {"id": "cz_4", "name": "English Channel", "center": [50.5, 1.0], "radius": 4.0, "severity": 0.60, "description": "Heavy traffic between North Sea and Atlantic"},
    {"id": "cz_5", "name": "Panama Canal Approach", "center": [9.0, -79.5], "radius": 3.0, "severity": 0.70, "description": "Drought-affected transit restrictions"},
    {"id": "cz_6", "name": "Shanghai Approaches", "center": [31.0, 122.5], "radius": 5.0, "severity": 0.70, "description": "Heavy port traffic and waiting areas"},
    {"id": "cz_7", "name": "Rotterdam Europoort", "center": [52.0, 4.0], "radius": 3.5, "severity": 0.55, "description": "Europe's busiest port complex"},
    {"id": "cz_8", "name": "South China Sea Lanes", "center": [12.0, 112.0], "radius": 10.0, "severity": 0.60, "description": "Heavy commercial traffic and fishing vessel congestion"},
]

INCIDENT_ZONES = [
    {"id": "iz_1", "name": "Bab el-Mandeb Incident Area", "center": [13.0, 43.0], "radius": 4.0, "severity": 0.85},
    {"id": "iz_2", "name": "South China Sea Disputes", "center": [14.0, 114.0], "radius": 8.0, "severity": 0.55},
    {"id": "iz_3", "name": "Black Sea Conflict Zone", "center": [44.0, 34.0], "radius": 5.0, "severity": 0.90},
    {"id": "iz_4", "name": "Persian Gulf Tensions", "center": [27.0, 51.0], "radius": 4.0, "severity": 0.65},
]


def _distance_to_zone(lat: float, lon: float, zone: Dict) -> float:
    """Calculate distance from point to zone center in degrees."""
    dlat = lat - zone["center"][0]
    dlon = lon - zone["center"][1]
    return math.sqrt(dlat ** 2 + dlon ** 2)


def _point_risk_from_zones(lat: float, lon: float, zones: List[Dict]) -> Tuple[float, List[str]]:
    """Calculate risk contribution from a set of zones for a given point.
    Uses cumulative risk from ALL nearby zones, not just the maximum."""
    cumulative_risk = 0.0
    drivers = []
    for zone in zones:
        dist = _distance_to_zone(lat, lon, zone)
        if dist < zone["radius"]:
            proximity_factor = 1.0 - (dist / zone["radius"])
            risk = zone["severity"] * proximity_factor
            cumulative_risk += risk  # accumulate, don't just take max
            if risk > 0.1:
                drivers.append({
                    "zone": zone["name"],
                    "risk_value": round(risk * 100, 1),
                    "description": zone.get("description", ""),
                })
    # Cap at 1.0
    return min(cumulative_risk, 1.0), drivers


def _ambient_ocean_risk(lat: float, lon: float) -> float:
    """Baseline ambient risk for being on the open ocean.
    Varies by region — higher in busy corridors, lower in open Pacific."""
    base = 0.15  # 15% baseline risk for any ocean voyage
    # Increase near major shipping corridors
    if 0 < lat < 30 and 40 < lon < 120:  # Indian Ocean / SE Asia
        base += 0.12
    if 25 < lat < 55 and -10 < lon < 40:  # Europe / Med
        base += 0.08
    if 30 < lat < 50 and 120 < lon < 180:  # East Asia
        base += 0.06
    if -10 < lat < 15 and 30 < lon < 60:  # Horn of Africa / Arabian Sea
        base += 0.15
    return min(base, 0.35)


def calculate_point_risk(lat: float, lon: float) -> Dict:
    """Calculate risk for a single coordinate point."""
    weather_risk, weather_drivers = _point_risk_from_zones(lat, lon, STORM_ZONES)
    piracy_risk, piracy_drivers = _point_risk_from_zones(lat, lon, PIRACY_ZONES)
    congestion_risk, congestion_drivers = _point_risk_from_zones(lat, lon, CONGESTION_ZONES)
    incident_risk, incident_drivers = _point_risk_from_zones(lat, lon, INCIDENT_ZONES)

    ambient = _ambient_ocean_risk(lat, lon)

    # Weighted risk score with ambient baseline
    total_risk = ambient + (
        0.35 * weather_risk +
        0.30 * piracy_risk +
        0.20 * congestion_risk +
        0.15 * incident_risk
    )
    total_risk = min(total_risk, 1.0)

    risk_level = "low" if total_risk < 0.3 else ("medium" if total_risk < 0.6 else "high")

    return {
        "lat": lat,
        "lon": lon,
        "total_risk": round(total_risk * 100, 1),
        "risk_level": risk_level,
        "weather_risk": round(weather_risk * 100, 1),
        "piracy_risk": round(piracy_risk * 100, 1),
        "congestion_risk": round(congestion_risk * 100, 1),
        "incident_risk": round(incident_risk * 100, 1),
        "drivers": weather_drivers + piracy_drivers + congestion_drivers + incident_drivers,
    }


def calculate_voyage_risk(coordinates: List[Tuple[float, float]]) -> Dict:
    """Calculate comprehensive voyage risk for an entire route."""
    point_risks = []
    all_drivers = {}
    max_risk = 0
    total_risk_sum = 0
    high_risk_segments = 0

    for lat, lon in coordinates:
        pr = calculate_point_risk(lat, lon)
        point_risks.append(pr)
        total_risk_sum += pr["total_risk"]
        if pr["total_risk"] > max_risk:
            max_risk = pr["total_risk"]
        if pr["risk_level"] == "high":
            high_risk_segments += 1

        for driver in pr["drivers"]:
            key = driver["zone"]
            if key not in all_drivers or driver["risk_value"] > all_drivers[key]["risk_value"]:
                all_drivers[key] = driver

    avg_risk = total_risk_sum / len(coordinates) if coordinates else 0

    # Voyage risk score: weighted combination of average and max risk
    voyage_risk_score = round(0.6 * avg_risk + 0.4 * max_risk, 1)

    # Classify overall risk
    if voyage_risk_score < 30:
        risk_category = "Low"
        risk_color = "#22c55e"
    elif voyage_risk_score < 50:
        risk_category = "Moderate"
        risk_color = "#eab308"
    elif voyage_risk_score < 70:
        risk_category = "High"
        risk_color = "#f97316"
    else:
        risk_category = "Critical"
        risk_color = "#ef4444"

    # Sort drivers by severity
    sorted_drivers = sorted(all_drivers.values(), key=lambda x: x["risk_value"], reverse=True)

    # Build risk segments for map coloring
    segments = []
    for i in range(len(point_risks) - 1):
        seg_risk = (point_risks[i]["total_risk"] + point_risks[i + 1]["total_risk"]) / 2
        if seg_risk < 20:
            color = "#22c55e"  # green
        elif seg_risk < 40:
            color = "#84cc16"  # lime
        elif seg_risk < 55:
            color = "#eab308"  # yellow
        elif seg_risk < 70:
            color = "#f97316"  # orange
        else:
            color = "#ef4444"  # red

        segments.append({
            "start": [point_risks[i]["lat"], point_risks[i]["lon"]],
            "end": [point_risks[i + 1]["lat"], point_risks[i + 1]["lon"]],
            "risk": round(seg_risk, 1),
            "color": color,
        })

    # SHAP-like explanations
    explanations = []
    for driver in sorted_drivers[:6]:
        explanations.append({
            "factor": driver["zone"],
            "contribution": f"+{driver['risk_value']:.0f}",
            "description": driver["description"],
        })

    return {
        "voyage_risk_score": voyage_risk_score,
        "risk_category": risk_category,
        "risk_color": risk_color,
        "average_risk": round(avg_risk, 1),
        "max_risk": round(max_risk, 1),
        "high_risk_segments": high_risk_segments,
        "total_segments": len(coordinates),
        "point_risks": point_risks,
        "risk_segments": segments,
        "risk_drivers": sorted_drivers[:8],
        "explanations": explanations,
    }


def get_risk_zones() -> Dict:
    """Return all risk zone data for map visualization."""
    return {
        "storm_zones": STORM_ZONES,
        "piracy_zones": PIRACY_ZONES,
        "congestion_zones": CONGESTION_ZONES,
        "incident_zones": INCIDENT_ZONES,
    }
