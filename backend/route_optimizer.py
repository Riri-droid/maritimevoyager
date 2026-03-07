"""
VoyageRisk AI - Route Optimizer
Generates fastest, safest, and balanced route alternatives between ports.
"""

import math
from typing import List, Dict, Tuple

from route_engine import (
    PORTS,
    MARITIME_WAYPOINTS,
    haversine_distance,
    interpolate_great_circle,
    generate_route,
)
from risk_engine import (
    STORM_ZONES,
    PIRACY_ZONES,
    CONGESTION_ZONES,
    INCIDENT_ZONES,
    _distance_to_zone,
)


ALL_RISK_ZONES = STORM_ZONES + PIRACY_ZONES + CONGESTION_ZONES + INCIDENT_ZONES


def _route_total_distance(coordinates: List[Tuple[float, float]]) -> float:
    total = 0.0
    for i in range(len(coordinates) - 1):
        total += haversine_distance(
            coordinates[i][0], coordinates[i][1],
            coordinates[i + 1][0], coordinates[i + 1][1],
        )
    return round(total, 1)


def _shift_point_away_from_zones(
    lat: float, lon: float, zones: List[Dict], strength: float = 1.0
) -> Tuple[float, float]:
    """Push a waypoint away from nearby risk zones.

    *strength* controls how aggressively the point is shifted:
      1.0 → full avoidance (safest)
      0.0 → no shift at all (fastest)
    """
    dlat_total = 0.0
    dlon_total = 0.0
    influence_count = 0

    for zone in zones:
        dist = _distance_to_zone(lat, lon, zone)
        if dist < zone["radius"] * 1.3 and dist > 0.01:
            # Direction away from zone center
            dlat = lat - zone["center"][0]
            dlon = lon - zone["center"][1]
            norm = math.sqrt(dlat ** 2 + dlon ** 2)
            if norm < 0.01:
                continue
            # Closer to center → stronger push
            push = zone["severity"] * (1.0 - dist / (zone["radius"] * 1.3))
            scale = push * strength * 3.0  # degrees of shift
            dlat_total += (dlat / norm) * scale
            dlon_total += (dlon / norm) * scale
            influence_count += 1

    if influence_count == 0:
        return lat, lon

    new_lat = lat + dlat_total / influence_count
    new_lon = lon + dlon_total / influence_count
    # Clamp latitude
    new_lat = max(-85.0, min(85.0, new_lat))
    return round(new_lat, 4), round(new_lon, 4)


def _build_route_coordinates(
    origin: str, destination: str, n_points: int = 50
) -> List[Tuple[float, float]]:
    """Return raw interpolated coordinates for a port pair (reuses route_engine logic)."""
    route = generate_route(origin, destination, n_points)
    return route["coordinates"]


def _apply_zone_avoidance(
    coordinates: List[Tuple[float, float]],
    zones: List[Dict],
    strength: float,
) -> List[Tuple[float, float]]:
    """Shift interior waypoints away from risk zones.

    The first and last points (port positions) are kept fixed.
    """
    if len(coordinates) <= 2:
        return coordinates

    result = [coordinates[0]]
    for pt in coordinates[1:-1]:
        shifted = _shift_point_away_from_zones(pt[0], pt[1], zones, strength)
        result.append(shifted)
    result.append(coordinates[-1])
    return result


# ─────────────────── Public API ───────────────────


def generate_fastest_route(origin_port: str, destination_port: str) -> Dict:
    """The fastest route is the existing great-circle / predefined waypoint route."""
    route = generate_route(origin_port, destination_port)
    return {
        "type": "fastest",
        "coordinates": route["coordinates"],
        "distance": route["total_distance_nm"],
        "origin": origin_port,
        "destination": destination_port,
    }


def generate_safest_route(
    origin_port: str, destination_port: str, risk_zones: List[Dict] | None = None
) -> Dict:
    """Generate a route that avoids high-risk zones as much as possible."""
    if risk_zones is None:
        risk_zones = ALL_RISK_ZONES

    base_coords = _build_route_coordinates(origin_port, destination_port)
    # Two-pass avoidance for stronger deviation
    shifted = _apply_zone_avoidance(base_coords, risk_zones, strength=1.0)
    shifted = _apply_zone_avoidance(shifted, risk_zones, strength=0.6)

    return {
        "type": "safest",
        "coordinates": shifted,
        "distance": _route_total_distance(shifted),
        "origin": origin_port,
        "destination": destination_port,
    }


def generate_balanced_route(
    origin_port: str, destination_port: str, risk_zones: List[Dict] | None = None
) -> Dict:
    """Moderate deviation – shorter than safest but avoids the worst zones."""
    if risk_zones is None:
        risk_zones = ALL_RISK_ZONES

    base_coords = _build_route_coordinates(origin_port, destination_port)
    shifted = _apply_zone_avoidance(base_coords, risk_zones, strength=0.45)

    return {
        "type": "balanced",
        "coordinates": shifted,
        "distance": _route_total_distance(shifted),
        "origin": origin_port,
        "destination": destination_port,
    }
