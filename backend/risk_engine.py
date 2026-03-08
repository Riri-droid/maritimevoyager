"""
VoyageRisk X - Risk Engine
Calculates voyage risk scores using environmental, operational, and maritime data.
"""

import math
import numpy as np
import random
from typing import List, Dict, Tuple

# ───────────────────────── Risk Zone Definitions ─────────────────────────

STORM_ZONES = [
    {"id": "sz_1", "name": "Arabian Sea Cyclone Belt", "center": [15.0, 65.0], "radius": 15.0, "severity": 0.75, "description": "Active cyclone formation zone during the monsoon season (May–October), with rapidly intensifying storms and severe wave heights. Vessels transiting this region face compressed warning times and significantly reduced visibility during peak cyclone activity."},
    {"id": "sz_2", "name": "Bay of Bengal Storm Zone", "center": [14.0, 88.0], "radius": 12.0, "severity": 0.80, "description": "Frequently impacted by tropical cyclones between May and November, this semi-enclosed basin amplifies storm surge and generates extreme sea states. Limited sea room and shallow coastal waters reduce options for evasive maneuvering."},
    {"id": "sz_3", "name": "Western Pacific Typhoon Belt", "center": [20.0, 135.0], "radius": 18.0, "severity": 0.85, "description": "The world's most active tropical cyclone basin, generating up to 30 named storms annually with the potential for rapid intensification. Typhoons can produce destructive winds exceeding 150 knots and extreme wave heights, demanding vigilant weather routing."},
    {"id": "sz_4", "name": "North Atlantic Hurricane Zone", "center": [25.0, -65.0], "radius": 20.0, "severity": 0.70, "description": "Primary hurricane formation and tracking zone active from June through November, with peak intensity during August–October. Vessels face the risk of rapidly intensifying systems requiring immediate course alterations and shelter planning."},
    {"id": "sz_5", "name": "Southern Indian Ocean Storm", "center": [-15.0, 75.0], "radius": 12.0, "severity": 0.65, "description": "Tropical cyclone activity peaks during the southern hemisphere summer (November–April), producing intense low-pressure systems with severe swells. The remoteness of this region limits access to emergency services and meteorological support."},
    {"id": "sz_6", "name": "Mediterranean Winter Storms", "center": [36.0, 18.0], "radius": 10.0, "severity": 0.45, "description": "Subject to intense winter gales driven by katabatic winds such as the Mistral and Bora, which can develop with very limited warning. Rapid storm development often produces Force 8–10 conditions in areas with restricted sea room."},
    {"id": "sz_7", "name": "North Pacific Storm Track", "center": [42.0, -160.0], "radius": 18.0, "severity": 0.60, "description": "A persistent extra-tropical storm track active year-round with conditions peaking in winter, generating significant wave heights exceeding 10 metres. Powerful North Pacific lows produce sustained gale-force winds that increase structural stress and crew fatigue on long passages."},
    {"id": "sz_8", "name": "Indian Ocean Monsoon Zone", "center": [5.0, 78.0], "radius": 14.0, "severity": 0.70, "description": "The southwest monsoon (June–September) generates persistent rough seas and heavy swell across major Indian Ocean shipping routes. Visibility is frequently reduced, vessel motions become severe, and deck operations are hazardous during peak monsoon intensity."},
]

PIRACY_ZONES = [
    {"id": "pz_1", "name": "Gulf of Aden", "center": [12.5, 47.0], "radius": 10.0, "severity": 0.90, "description": "High-risk corridor for Somali piracy and armed robbery at sea, connecting the Red Sea to the Indian Ocean. Vessels are strongly advised to transit under naval escort and implement IMO BMP5 best management practices."},
    {"id": "pz_2", "name": "Strait of Malacca", "center": [2.5, 101.5], "radius": 6.0, "severity": 0.65, "description": "Narrow, high-traffic waterway with persistent low-level piracy, opportunistic robbery, and theft targeting slow or anchored vessels. Limited sea room and mandatory traffic separation schemes increase vulnerability to boarding attempts."},
    {"id": "pz_3", "name": "Gulf of Guinea", "center": [4.0, 3.0], "radius": 8.0, "severity": 0.85, "description": "The most active piracy region globally, accounting for the majority of worldwide crew kidnappings for ransom. Armed criminal groups conduct violent attacks on both anchored and transiting vessels along the West African coastline."},
    {"id": "pz_4", "name": "Sulu-Celebes Sea", "center": [6.0, 122.0], "radius": 6.0, "severity": 0.70, "description": "Sustained threat of crew kidnapping for ransom by militant groups operating in the southern Philippines region. Armed robbery and vessel hijacking incidents are regularly reported across this archipelagic sea area."},
    {"id": "pz_5", "name": "Bangladesh Coast", "center": [21.5, 90.0], "radius": 5.0, "severity": 0.50, "description": "Low-level piracy primarily targeting anchored vessels awaiting berths in the Chittagong port approaches. Theft of stores and ship's equipment is commonly reported during overnight anchorage periods."},
    {"id": "pz_6", "name": "Red Sea / Bab el-Mandeb", "center": [13.5, 42.5], "radius": 7.0, "severity": 0.80, "description": "Active Houthi drone and missile attacks represent a critical and ongoing security threat to transiting commercial vessels. Major shipping lines have rerouted around the Cape of Good Hope following the significant increase in attacks that began in late 2023."},
    {"id": "pz_7", "name": "Somali Basin", "center": [8.0, 55.0], "radius": 12.0, "severity": 0.75, "description": "Extended operational area for Somali piracy groups using mother ships to conduct long-range attacks in the western Indian Ocean. Vessels should maintain a recommended buffer distance of at least 600 nautical miles from the Somali coast where operationally possible."},
]

CONGESTION_ZONES = [
    {"id": "cz_1", "name": "Singapore Strait", "center": [1.25, 103.85], "radius": 5.0, "severity": 0.85, "description": "The world's busiest shipping strait, handling over 100,000 vessel transits annually through restricted and shallow waters. Mandatory traffic separation schemes and vessel reporting requirements apply, with high collision and grounding risk in the confined fairway."},
    {"id": "cz_2", "name": "Suez Canal", "center": [30.5, 32.3], "radius": 4.0, "severity": 0.80, "description": "Critical single-lane chokepoint connecting the Mediterranean and Red Sea, carrying approximately 12% of global seaborne trade. Transit disruptions from groundings, political instability, or convoy scheduling issues can cause multi-day delays with severe commercial consequences."},
    {"id": "cz_3", "name": "Strait of Hormuz", "center": [26.5, 56.3], "radius": 5.0, "severity": 0.75, "description": "Critical oil shipping bottleneck handling approximately 20% of global seaborne petroleum transit through a 33-kilometre-wide navigable channel. Periodic geopolitical tensions and naval activity in the Persian Gulf create security incidents and unpredictable navigational restrictions."},
    {"id": "cz_4", "name": "English Channel", "center": [50.5, 1.0], "radius": 4.0, "severity": 0.60, "description": "One of the world's busiest waterways, with constant high-density vessel traffic navigating between the North Sea and the Atlantic Ocean. Mandatory Traffic Separation Schemes apply, and poor visibility conditions during autumn and winter regularly elevate collision risk."},
    {"id": "cz_5", "name": "Panama Canal Approach", "center": [9.0, -79.5], "radius": 3.0, "severity": 0.70, "description": "Persistent drought conditions have reduced canal water levels, causing draft restrictions and extended vessel waiting periods of several days. Reduced daily lock slot allocations and additional fees for draft exemptions are adversely impacting voyage schedules and operating costs."},
    {"id": "cz_6", "name": "Shanghai Approaches", "center": [31.0, 122.5], "radius": 5.0, "severity": 0.70, "description": "Major vessel queuing area serving the world's busiest container port, with intense and complex traffic in confined approach channels. High traffic density, schedule delays, and frequent vessel interactions significantly increase the risk of collision and near-miss incidents."},
    {"id": "cz_7", "name": "Rotterdam Europoort", "center": [52.0, 4.0], "radius": 3.5, "severity": 0.55, "description": "Europe's largest and busiest port complex, featuring extensive industrial waterway networks and continuous vessel movements at all hours. Restricted channels, tidal windows, and dense commercial traffic require precise passage planning and compulsory local pilotage."},
    {"id": "cz_8", "name": "South China Sea Lanes", "center": [12.0, 112.0], "radius": 10.0, "severity": 0.60, "description": "Heavily trafficked commercial corridor with dense fishing fleets, unlit small craft, and contested maritime territorial claims creating navigational complexity. Vessels must maintain heightened vigilance when transiting overlapping traffic flows and politically sensitive maritime boundary areas."},
]

INCIDENT_ZONES = [
    {"id": "iz_1", "name": "Bab el-Mandeb Incident Area", "center": [13.0, 43.0], "radius": 4.0, "severity": 0.85, "description": "Concentrated zone of Houthi-linked maritime attacks targeting commercial vessels transiting this 30-kilometre-wide strategic chokepoint. Mandatory threat assessment reports and enhanced bridge watchkeeping procedures are required for all transiting vessels."},
    {"id": "iz_2", "name": "South China Sea Disputes", "center": [14.0, 114.0], "radius": 8.0, "severity": 0.55, "description": "Overlapping territorial claims and a significant military presence from multiple nations create unpredictable navigational hazards. Vessels may encounter assertive naval and coast guard activities enforcing competing maritime boundary interpretations."},
    {"id": "iz_3", "name": "Black Sea Conflict Zone", "center": [44.0, 34.0], "radius": 5.0, "severity": 0.90, "description": "Active conflict zone with documented attacks on commercial shipping and uncharted mine threats resulting from the ongoing Russia-Ukraine war. Most insurance markets have restricted or excluded coverage, and many commercial operators have suspended Black Sea operations entirely."},
    {"id": "iz_4", "name": "Persian Gulf Tensions", "center": [27.0, 51.0], "radius": 4.0, "severity": 0.65, "description": "Periodic seizures and harassment of commercial vessels by Iranian naval forces create unpredictable security risks in Gulf waters. Vessels should maintain continuous radio watches on international distress frequencies and hold contingency plans for unexpected military encounters."},
]


# ───────────────── Risk Mitigation Strategies ─────────────────────

MITIGATION_STRATEGIES = {
    "traffic_density": [
        "Reduce vessel speed in congested zones",
        "Increase radar and AIS monitoring frequency",
        "Follow traffic separation schemes strictly",
        "Maintain enhanced bridge watch during transit",
        "Coordinate with VTS (Vessel Traffic Service) for real-time guidance",
    ],
    "weather_severity": [
        "Consult updated weather routing services before departure",
        "Alter course to avoid storm cells where possible",
        "Reduce speed to minimise structural stress in heavy seas",
        "Secure all deck cargo and close watertight doors",
        "Increase weather report polling to every 3 hours",
    ],
    "piracy_risk": [
        "Register with UKMTO and follow BMP5 best-management practices",
        "Activate ship security alert system (SSAS)",
        "Deploy physical anti-boarding measures (razor wire, water cannons)",
        "Transit with naval escort or in convoy where available",
        "Maintain maximum safe speed through high-risk areas",
    ],
    "seasonal_risk": [
        "Schedule departure outside peak cyclone / monsoon window if feasible",
        "Pre-plan alternative port-of-refuge options along the route",
        "Carry additional fuel reserves for potential weather diversions",
        "Brief crew on seasonal hazard patterns for the transit region",
    ],
    "route_complexity": [
        "Engage experienced local pilots for chokepoint transits",
        "Simplify passage plan to reduce unnecessary heading changes",
        "Use ECDIS with up-to-date chart corrections",
        "Conduct pre-departure bridge-team briefing on critical waypoints",
    ],
}

_ZONE_TO_FACTOR = {}
for zone in STORM_ZONES:
    _ZONE_TO_FACTOR[zone["name"]] = "weather_severity"
for zone in PIRACY_ZONES:
    _ZONE_TO_FACTOR[zone["name"]] = "piracy_risk"
for zone in CONGESTION_ZONES:
    _ZONE_TO_FACTOR[zone["name"]] = "traffic_density"
for zone in INCIDENT_ZONES:
    _ZONE_TO_FACTOR[zone["name"]] = "piracy_risk"


def _get_mitigation_for_driver(zone_name: str) -> List[str]:
    """Return mitigation strategies applicable to a risk driver zone."""
    factor = _ZONE_TO_FACTOR.get(zone_name, "route_complexity")
    return MITIGATION_STRATEGIES.get(factor, [])


def _distance_to_zone(lat: float, lon: float, zone: Dict) -> float:
    """Calculate distance from point to zone center in degrees."""
    dlat = lat - zone["center"][0]
    dlon = lon - zone["center"][1]
    return math.sqrt(dlat ** 2 + dlon ** 2)


# ───────────────────────── Weighted Risk Model ─────────────────────────

RISK_WEIGHTS = {
    "weather":          0.20,
    "traffic":          0.25,
    "cargo":            0.20,
    "season":           0.20,
    "route_complexity": 0.15,
}

# Months when cyclone / monsoon seasons are most active
_CYCLONE_MONTHS = {5, 6, 7, 8, 9, 10, 11}


def _compute_risk_breakdown(
    point_risks: List[Dict],
    coordinates: List[Tuple[float, float]],
) -> Tuple[float, Dict]:
    """Derive per-factor scores from route point data and return
    (voyage_risk_score, risk_breakdown_dict).

    Each factor produces a 0-100 score.  The final voyage risk is the
    weighted sum of these scores, clamped to [0, 100].
    """
    import datetime
    n = len(point_risks) or 1

    # ── Weather Severity ──
    # Average and peak weather exposure along the route
    weather_vals = [pr["weather_risk"] for pr in point_risks]
    avg_weather = sum(weather_vals) / n
    max_weather = max(weather_vals) if weather_vals else 0
    weather_score = round(0.6 * avg_weather + 0.4 * max_weather, 1)

    # ── Traffic Density ──
    # Derived from congestion zone exposure
    traffic_vals = [pr["congestion_risk"] for pr in point_risks]
    avg_traffic = sum(traffic_vals) / n
    max_traffic = max(traffic_vals) if traffic_vals else 0
    traffic_score = round(0.5 * avg_traffic + 0.5 * max_traffic, 1)

    # ── Cargo Type Risk ──
    # Approximated from piracy / incident exposure (high-value cargo
    # attracts piracy; hazardous cargo amplifies incident severity)
    piracy_vals = [pr["piracy_risk"] for pr in point_risks]
    incident_vals = [pr["incident_risk"] for pr in point_risks]
    avg_piracy = sum(piracy_vals) / n
    avg_incident = sum(incident_vals) / n
    cargo_score = round(min(0.6 * avg_piracy + 0.4 * avg_incident + 15, 100), 1)

    # ── Seasonal Factors ──
    # Higher when current month falls in cyclone / monsoon season AND
    # the route traverses storm-prone latitudes (0-30 N / S)
    now_month = datetime.datetime.now().month
    seasonal_base = 55.0 if now_month in _CYCLONE_MONTHS else 25.0
    tropical_pts = sum(1 for lat, _ in coordinates if -30 < lat < 30)
    tropical_frac = tropical_pts / max(len(coordinates), 1)
    season_score = round(min(seasonal_base + 30 * tropical_frac, 100), 1)

    # ── Route Complexity ──
    # Based on total waypoints, heading changes, and chokepoint proximity
    heading_changes = 0
    for i in range(2, len(coordinates)):
        lat0, lon0 = coordinates[i - 2]
        lat1, lon1 = coordinates[i - 1]
        lat2, lon2 = coordinates[i]
        d_bear1 = math.atan2(lon1 - lon0, lat1 - lat0)
        d_bear2 = math.atan2(lon2 - lon1, lat2 - lat1)
        turn = abs(d_bear2 - d_bear1)
        if turn > math.pi:
            turn = 2 * math.pi - turn
        if turn > 0.3:  # ~17 degrees
            heading_changes += 1
    waypoint_factor = min(len(coordinates) / 80.0, 1.0) * 40
    turn_factor = min(heading_changes / 15.0, 1.0) * 60
    complexity_score = round(min(waypoint_factor + turn_factor, 100), 1)

    # ── Weighted sum ──
    scores = {
        "weather":          weather_score,
        "traffic":          traffic_score,
        "cargo":            cargo_score,
        "season":           season_score,
        "route_complexity": complexity_score,
    }

    factor_labels = {
        "weather":          "Weather Severity",
        "traffic":          "Traffic Density",
        "cargo":            "Cargo Type Risk",
        "season":           "Seasonal Factors",
        "route_complexity": "Route Complexity",
    }

    total = 0.0
    breakdown = {}
    for key, weight in RISK_WEIGHTS.items():
        s = scores[key]
        contrib = round(s * weight, 1)
        total += contrib
        breakdown[key] = {
            "label": factor_labels[key],
            "score": s,
            "weight": weight,
            "contribution": contrib,
        }

    voyage_risk_score = round(min(max(total, 0), 100), 1)

    # Sort factors by contribution descending for a readable equation
    ordered = sorted(breakdown.values(), key=lambda x: x["contribution"], reverse=True)

    # Step 1 – substitution: (score × weight) + ...
    sub_parts = [f"({f['score']} × {f['weight']})" for f in ordered]
    equation_substitution = " + ".join(sub_parts)

    # Step 2 – multiplication results: contrib + ...
    mul_parts = [str(f["contribution"]) for f in ordered]
    equation_multiplication = " + ".join(mul_parts)

    equation_steps = {
        "equation_substitution": equation_substitution,
        "equation_multiplication": equation_multiplication,
        "final_sum": voyage_risk_score,
    }

    return voyage_risk_score, breakdown, equation_steps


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

    # ── Weighted factor model ──
    voyage_risk_score, risk_breakdown, equation_steps = _compute_risk_breakdown(point_risks, coordinates)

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

    # Sort drivers by severity and attach mitigation strategies
    for driver in all_drivers.values():
        driver["mitigation"] = _get_mitigation_for_driver(driver["zone"])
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
        "risk_breakdown": risk_breakdown,
        "equation_steps": equation_steps,
    }


def calculate_route_metrics(coordinates: List[Tuple[float, float]]) -> Dict:
    """Return distance, duration and risk score for a coordinate list."""
    from route_engine import haversine_distance  # deferred to avoid circular import

    total_dist = 0.0
    for i in range(len(coordinates) - 1):
        total_dist += haversine_distance(
            coordinates[i][0], coordinates[i][1],
            coordinates[i + 1][0], coordinates[i + 1][1],
        )
    # Distance in km (1 NM ≈ 1.852 km)
    distance_km = round(total_dist * 1.852, 1)
    duration_hours = round(total_dist / 14.0, 1)  # 14-knot average

    risk_data = calculate_voyage_risk(coordinates)

    return {
        "distance_nm": round(total_dist, 1),
        "distance_km": distance_km,
        "duration_hours": duration_hours,
        "risk_score": risk_data["voyage_risk_score"],
    }


def get_risk_zones() -> Dict:
    """Return all risk zone data for map visualization."""
    return {
        "storm_zones": STORM_ZONES,
        "piracy_zones": PIRACY_ZONES,
        "congestion_zones": CONGESTION_ZONES,
        "incident_zones": INCIDENT_ZONES,
    }


# ───────────────────────── Spatial Risk Heatmap ─────────────────────────

_heatmap_cache: Dict = {"points": None, "updated_at": 0.0}
_HEATMAP_TTL = 600  # seconds — refresh every 10 minutes


def generate_risk_heatmap() -> List:
    """Generate kernel-density-style heatmap points from all risk zone sources.

    Returns a list of [lat, lon, intensity] triples with intensity in [0, 1].
    Results are cached in-process and reused until the TTL expires.
    """
    import time

    now = time.time()
    if _heatmap_cache["points"] is not None and (now - _heatmap_cache["updated_at"]) < _HEATMAP_TTL:
        return _heatmap_cache["points"]

    rng = random.Random(42)  # deterministic seed for reproducibility
    points: List[List[float]] = []

    all_zones = (
        [(z, 1.00) for z in STORM_ZONES]
        + [(z, 1.00) for z in PIRACY_ZONES]
        + [(z, 0.80) for z in CONGESTION_ZONES]
        + [(z, 0.90) for z in INCIDENT_ZONES]
    )

    for zone, type_weight in all_zones:
        clat, clon = zone["center"]
        severity = zone["severity"]
        radius = zone["radius"]

        # Scale point count with zone area so larger zones produce denser coverage
        n_pts = max(30, int(radius * radius * 0.8))

        for _ in range(n_pts):
            # Gaussian distribution centred on zone — denser at core, sparse at edges
            lat = clat + rng.gauss(0, radius * 0.35)
            lon = clon + rng.gauss(0, radius * 0.35)

            # Clamp to world bounds
            lat = max(-85.0, min(85.0, lat))
            lon = max(-180.0, min(180.0, lon))

            # Distance-based falloff from centre
            dist = math.sqrt((lat - clat) ** 2 + (lon - clon) ** 2)
            falloff = max(0.0, 1.0 - (dist / (radius * 1.2)))

            # Intensity: combines severity, type weight, and distance falloff
            intensity = round(min(1.0, severity * type_weight * falloff + rng.uniform(0, 0.05)), 3)
            if intensity > 0.02:
                points.append([round(lat, 4), round(lon, 4), intensity])

    _heatmap_cache["points"] = points
    _heatmap_cache["updated_at"] = now
    return points
