"""
VoyageRisk AI - Route Engine
Generates maritime routes between ports using coordinate interpolation.
"""

import math
import os
import logging
import zipfile
import urllib.request
import numpy as np
from typing import List, Dict, Tuple

try:
    import geopandas as gpd
    from shapely.geometry import Point as ShapelyPoint
    _GEOSPATIAL_AVAILABLE = True
except ImportError:
    _GEOSPATIAL_AVAILABLE = False

logger = logging.getLogger(__name__)

# Natural Earth 110m land polygons — downloaded once and cached on disk
LAND_POLYGONS_URL = "https://naturalearth.s3.amazonaws.com/110m_physical/ne_110m_land.zip"
_LAND_GEOMETRY = None  # Cached shapely unary_union of all land polygons

# Port coordinates database
PORTS = {
    "Dubai": {"lat": 25.2760, "lon": 55.2962, "country": "UAE"},
    "Singapore": {"lat": 1.2644, "lon": 103.8222, "country": "Singapore"},
    "Rotterdam": {"lat": 51.9225, "lon": 4.4792, "country": "Netherlands"},
    "Shanghai": {"lat": 31.2304, "lon": 121.4737, "country": "China"},
    "Los Angeles": {"lat": 33.7405, "lon": -118.2653, "country": "USA"},
    "Tokyo": {"lat": 35.6528, "lon": 139.8394, "country": "Japan"},
    "Mumbai": {"lat": 18.9388, "lon": 72.8354, "country": "India"},
    "Cape Town": {"lat": -33.9072, "lon": 18.4173, "country": "South Africa"},
    "New York": {"lat": 40.6892, "lon": -74.0445, "country": "USA"},
    "Hamburg": {"lat": 53.5461, "lon": 9.9661, "country": "Germany"},
    "Busan": {"lat": 35.0951, "lon": 129.0104, "country": "South Korea"},
    "Jeddah": {"lat": 21.5169, "lon": 39.1653, "country": "Saudi Arabia"},
}

# Maritime waypoints for realistic routing (avoiding land masses)
MARITIME_WAYPOINTS = {
    ("Dubai", "Singapore"): [
        (25.27, 55.30), (24.50, 56.50), (22.00, 59.80),
        (18.00, 62.00), (12.50, 65.00), (8.00, 72.00),
        (5.00, 78.00), (3.00, 85.00), (2.00, 95.00),
        (1.26, 103.82)
    ],
    ("Rotterdam", "Shanghai"): [
        (51.92, 4.48), (50.50, 0.50), (48.50, -5.50),
        (36.00, -5.80), (33.00, 32.50), (28.00, 33.50),
        (12.50, 43.50), (10.00, 55.00), (8.00, 72.00),
        (5.00, 80.00), (3.00, 95.00), (2.00, 104.00),
        (8.00, 110.00), (18.00, 115.00), (31.23, 121.47)
    ],
    ("Los Angeles", "Tokyo"): [
        (33.74, -118.27), (34.50, -125.00), (36.00, -135.00),
        (38.00, -145.00), (40.00, -155.00), (42.00, -165.00),
        (42.00, -175.00), (41.00, 175.00), (40.00, 165.00),
        (39.00, 155.00), (37.50, 145.00), (35.65, 139.84)
    ],
    ("Dubai", "Jeddah"): [
        (25.27, 55.30), (24.50, 56.50), (22.50, 59.50),
        (18.00, 57.00), (15.00, 50.00), (13.00, 44.50),
        (15.00, 42.00), (18.00, 40.50), (21.52, 39.17)
    ],
}

# ───────────────── Maritime Chokepoints & Corridors ─────────────────

MARITIME_CHOKEPOINTS = {
    "gibraltar":     {"lat": 36.0,  "lon": -5.6},
    "suez_north":    {"lat": 31.2,  "lon": 32.3},
    "suez_south":    {"lat": 29.9,  "lon": 32.5},
    "bab_el_mandeb": {"lat": 12.6,  "lon": 43.3},
    "malacca":       {"lat": 2.5,   "lon": 101.0},
    "hormuz":        {"lat": 26.5,  "lon": 56.3},
    "panama_north":  {"lat": 9.3,   "lon": -79.9},
    "panama_south":  {"lat": 8.9,   "lon": -79.5},
}


def _chokepoint_coords(name: str) -> Tuple[float, float]:
    """Return (lat, lon) for a named chokepoint."""
    cp = MARITIME_CHOKEPOINTS[name]
    return (cp["lat"], cp["lon"])


# Region classification for ports
def _port_region(port_name: str) -> str:
    """Classify a port into a broad geographic region."""
    p = PORTS[port_name]
    lat, lon = p["lat"], p["lon"]

    if 35 < lat < 72 and -15 < lon < 40:      # Europe
        return "europe"
    if -35 < lat < 35 and -25 < lon < 60:      # Africa / Middle-East
        if 12 < lat < 35 and 30 < lon < 60:
            return "middle_east"
        return "africa"
    if -15 < lat < 45 and 60 < lon < 145:      # Asia
        return "asia"
    if 15 < lat < 72 and -170 < lon < -50:     # North America
        return "north_america"
    if -60 < lat < 15 and -120 < lon < -30:    # South America
        return "south_america"
    return "other"


def _get_corridor_for_pair(origin: str, destination: str) -> List[Tuple[float, float]]:
    """Determine which maritime corridor waypoints to use for a port pair.

    Returns a list of (lat, lon) waypoints the route should pass through,
    or an empty list if no corridor applies (fall back to direct A*).
    """
    r_o = _port_region(origin)
    r_d = _port_region(destination)
    regions = {r_o, r_d}

    # Europe <-> Asia: Suez corridor
    if regions == {"europe", "asia"} or regions == {"europe", "middle_east"}:
        corridor_names = ["gibraltar", "suez_north", "suez_south", "bab_el_mandeb"]
        if "asia" in regions:
            corridor_names.append("malacca")
        # Reverse if destination is westward
        if r_o == "asia" or r_o == "middle_east":
            corridor_names = list(reversed(corridor_names))
        return [_chokepoint_coords(n) for n in corridor_names]

    # Middle East <-> Asia: Hormuz + Indian Ocean + Malacca
    if regions == {"middle_east", "asia"}:
        corridor_names = ["hormuz", "malacca"]
        if r_o == "asia":
            corridor_names = list(reversed(corridor_names))
        return [_chokepoint_coords(n) for n in corridor_names]

    # North America (East Coast/Gulf) <-> Europe via Atlantic (no corridor needed)
    # North America (West Coast) <-> East Asia: trans-Pacific (no corridor)

    # North America <-> Europe via Panama if west coast
    if "north_america" in regions and ("asia" in regions):
        o_data = PORTS[origin]
        d_data = PORTS[destination]
        # Both Pacific-facing: trans-Pacific, no corridor
        if o_data["lon"] < -100 and d_data["lon"] > 60:
            return []  # trans-Pacific direct
        if d_data["lon"] < -100 and o_data["lon"] > 60:
            return []

    # Atlantic <-> Pacific: Panama corridor
    if "north_america" in regions or "south_america" in regions:
        o_data = PORTS[origin]
        d_data = PORTS[destination]
        # One side Atlantic, other Pacific — use Panama
        o_atlantic = o_data["lon"] > -100
        d_atlantic = d_data["lon"] > -100
        if o_atlantic != d_atlantic:
            corridor_names = ["panama_north", "panama_south"]
            if not o_atlantic:
                corridor_names = ["panama_south", "panama_north"]
            return [_chokepoint_coords(n) for n in corridor_names]

    # Europe <-> Africa (east coast): Suez
    if regions == {"europe", "africa"}:
        d_data = PORTS[destination if r_d == "africa" else origin]
        if d_data["lon"] > 30:  # east Africa — route via Suez
            corridor_names = ["gibraltar", "suez_north", "suez_south", "bab_el_mandeb"]
            if r_o == "africa":
                corridor_names = list(reversed(corridor_names))
            return [_chokepoint_coords(n) for n in corridor_names]

    return []  # no corridor — direct A*


def load_land_polygons():
    """Download (once) and load Natural Earth 110m land polygons.

    The zip archive is cached in backend/data/ so subsequent server
    restarts skip the download entirely.  The resulting shapely geometry
    union is stored in the module-level ``_LAND_GEOMETRY`` variable.

    Returns the cached geometry, or None if geospatial deps are missing.
    """
    global _LAND_GEOMETRY
    if not _GEOSPATIAL_AVAILABLE:
        logger.warning("geopandas/shapely not installed — land detection disabled.")
        return None
    if _LAND_GEOMETRY is not None:
        return _LAND_GEOMETRY

    data_dir = os.path.join(os.path.dirname(__file__), "data")
    zip_path = os.path.join(data_dir, "ne_110m_land.zip")
    extract_dir = os.path.join(data_dir, "ne_110m_land")
    shp_path = os.path.join(extract_dir, "ne_110m_land.shp")

    if not os.path.exists(shp_path):
        if not os.path.exists(zip_path):
            logger.info("Downloading Natural Earth 110m land polygons from %s", LAND_POLYGONS_URL)
            urllib.request.urlretrieve(LAND_POLYGONS_URL, zip_path)  # noqa: S310
            logger.info("Download complete.")
        os.makedirs(extract_dir, exist_ok=True)
        with zipfile.ZipFile(zip_path, "r") as zf:
            zf.extractall(extract_dir)
        logger.info("Extracted land polygon shapefile to %s", extract_dir)

    gdf = gpd.read_file(shp_path)
    _LAND_GEOMETRY = gdf.geometry.unary_union
    logger.info("Land polygons loaded: %d features.", len(gdf))
    return _LAND_GEOMETRY


def is_point_on_land(lat: float, lon: float) -> bool:
    """Return True if the coordinate (lat, lon) lies inside a land polygon.

    Uses the cached Natural Earth 110m land polygon union loaded by
    :func:`load_land_polygons`.  Falls back to ``False`` gracefully when
    geospatial libraries are unavailable or the dataset has not been loaded.

    Note: Shapely uses (x=longitude, y=latitude) coordinate order.
    """
    global _LAND_GEOMETRY
    if not _GEOSPATIAL_AVAILABLE:
        return False
    if _LAND_GEOMETRY is None:
        try:
            load_land_polygons()
        except Exception as exc:
            logger.error("Failed to load land polygons: %s", exc)
            return False
    if _LAND_GEOMETRY is None:
        return False
    point = ShapelyPoint(lon, lat)  # x=lon, y=lat
    return bool(_LAND_GEOMETRY.contains(point))


def _densify_for_validation(
    route_points: List[Tuple[float, float]], target_total: int = 200
) -> List[Tuple[float, float]]:
    """Re-sample *route_points* to approximately *target_total* evenly
    distributed points using great-circle interpolation.

    This ensures land-detection checks at high resolution regardless of how
    many display points the original route was generated with.
    """
    if len(route_points) < 2:
        return route_points
    n_segments = len(route_points) - 1
    pts_per_segment = max(target_total // n_segments, 4)
    dense: List[Tuple[float, float]] = []
    for i in range(n_segments):
        seg = interpolate_great_circle(route_points[i], route_points[i + 1], pts_per_segment)
        if i > 0:
            seg = seg[1:]  # drop duplicate junction point
        dense.extend(seg)
    return dense


def validate_ocean_route(route_points: List[Tuple[float, float]]) -> bool:
    """Return True if no interior waypoint of the route lies on land.

    The route is first densified to ~200 points via great-circle
    interpolation so that coastlines and islands smaller than the original
    segment spacing cannot be missed.

    Endpoint coordinates (first and last) are excluded from checks because
    coastal port locations can sit on the 110m polygon boundary and produce
    false positives.

    Returns True (valid) when geospatial data is unavailable so that the
    rest of the routing pipeline is never blocked by a missing dataset.
    """
    if not _GEOSPATIAL_AVAILABLE:
        return True  # can't validate without geospatial deps — allow route
    dense = _densify_for_validation(route_points, target_total=200)
    interior = dense[1:-1] if len(dense) > 2 else dense
    for lat, lon in interior:
        if is_point_on_land(lat, lon):  # ShapelyPoint(lon, lat) inside is_point_on_land
            logger.debug("Land intersection detected at (%.4f, %.4f)", lat, lon)
            return False
    return True


def _build_deflected_route(
    start: Tuple[float, float],
    end: Tuple[float, float],
    lat_shift: float,
    n_points: int,
) -> List[Tuple[float, float]]:
    """Build a route via a mid-ocean waypoint shifted *lat_shift* degrees from
    the arithmetic midpoint of start and end.

    Two great-circle legs — start → via and via → end — are interpolated and
    joined into a single coordinate list.
    """
    mid_lat = (start[0] + end[0]) / 2.0 + lat_shift
    mid_lon = (start[1] + end[1]) / 2.0
    mid_lat = max(-85.0, min(85.0, mid_lat))  # clamp to valid lat range
    via = (mid_lat, mid_lon)
    half = max(n_points // 2, 2)
    leg1 = interpolate_great_circle(start, via, half)
    leg2 = interpolate_great_circle(via, end, half)
    return leg1 + leg2[1:]  # drop duplicate via-point at join


def get_ports() -> Dict:
    """Return available ports."""
    return PORTS


def haversine_distance(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate distance between two coordinates in nautical miles."""
    R = 3440.065  # Earth radius in nautical miles
    lat1, lon1, lat2, lon2 = map(math.radians, [lat1, lon1, lat2, lon2])
    dlat = lat2 - lat1
    dlon = lon2 - lon1
    a = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    c = 2 * math.asin(math.sqrt(a))
    return R * c


def interpolate_great_circle(start: Tuple[float, float], end: Tuple[float, float], n_points: int = 50) -> List[Tuple[float, float]]:
    """Interpolate points along a great circle route."""
    lat1, lon1 = math.radians(start[0]), math.radians(start[1])
    lat2, lon2 = math.radians(end[0]), math.radians(end[1])

    d = 2 * math.asin(math.sqrt(
        math.sin((lat2 - lat1) / 2) ** 2 +
        math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    ))

    if d < 1e-10:
        return [start, end]

    points = []
    for i in range(n_points + 1):
        f = i / n_points
        A = math.sin((1 - f) * d) / math.sin(d)
        B = math.sin(f * d) / math.sin(d)
        x = A * math.cos(lat1) * math.cos(lon1) + B * math.cos(lat2) * math.cos(lon2)
        y = A * math.cos(lat1) * math.sin(lon1) + B * math.cos(lat2) * math.sin(lon2)
        z = A * math.sin(lat1) + B * math.sin(lat2)
        lat = math.atan2(z, math.sqrt(x ** 2 + y ** 2))
        lon = math.atan2(y, x)
        points.append((round(math.degrees(lat), 4), round(math.degrees(lon), 4)))

    return points


def generate_route(origin: str, destination: str, n_points: int = 50) -> Dict:
    """Generate a maritime route between two ports.

    Uses the ocean-grid A* pathfinder to guarantee the route stays over
    water.  Falls back to the legacy great-circle / waypoint approach only
    when geospatial libraries are unavailable.
    """
    if origin not in PORTS or destination not in PORTS:
        raise ValueError(f"Unknown port. Available ports: {list(PORTS.keys())}")

    origin_data = PORTS[origin]
    dest_data = PORTS[destination]

    # --- A*-based ocean routing (primary path) ---
    if _GEOSPATIAL_AVAILABLE:
        from ocean_grid import find_ocean_route, find_ocean_route_via_waypoints, ensure_grid
        ensure_grid()

        corridor_wps = _get_corridor_for_pair(origin, destination)
        if corridor_wps:
            coords = find_ocean_route_via_waypoints(
                origin_data["lat"], origin_data["lon"],
                dest_data["lat"], dest_data["lon"],
                waypoints=corridor_wps,
                mode="fastest",
                target_points=max(n_points, 40),
            )
        else:
            coords = find_ocean_route(
                origin_data["lat"], origin_data["lon"],
                dest_data["lat"], dest_data["lon"],
                mode="fastest",
                target_points=max(n_points, 40),
            )
        if coords is not None:
            coordinates = coords
        else:
            logger.warning(
                "A* found no path %s→%s; falling back to legacy routing.",
                origin, destination,
            )
            coordinates = _legacy_route_coords(origin, destination, n_points)
    else:
        coordinates = _legacy_route_coords(origin, destination, n_points)

    # Calculate total distance
    total_distance = 0
    for i in range(len(coordinates) - 1):
        total_distance += haversine_distance(
            coordinates[i][0], coordinates[i][1],
            coordinates[i + 1][0], coordinates[i + 1][1]
        )

    # Estimate voyage duration (average 14 knots)
    avg_speed = 14.0
    duration_hours = total_distance / avg_speed
    duration_days = duration_hours / 24

    return {
        "origin": origin,
        "destination": destination,
        "origin_coords": [origin_data["lat"], origin_data["lon"]],
        "destination_coords": [dest_data["lat"], dest_data["lon"]],
        "coordinates": coordinates,
        "total_distance_nm": round(total_distance, 1),
        "estimated_duration_days": round(duration_days, 1),
        "num_waypoints": len(coordinates),
    }


def _legacy_route_coords(
    origin: str, destination: str, n_points: int
) -> List[Tuple[float, float]]:
    """Legacy great-circle / predefined waypoint route with deflection-based
    land avoidance.  Used only as a fallback when the ocean grid is not
    available.
    """
    origin_data = PORTS[origin]
    dest_data = PORTS[destination]

    key = (origin, destination)
    reverse_key = (destination, origin)

    if key in MARITIME_WAYPOINTS:
        waypoints = MARITIME_WAYPOINTS[key]
    elif reverse_key in MARITIME_WAYPOINTS:
        waypoints = list(reversed(MARITIME_WAYPOINTS[reverse_key]))
    else:
        waypoints = None

    if waypoints:
        coordinates: List[Tuple[float, float]] = []
        for i in range(len(waypoints) - 1):
            segment_points = n_points // (len(waypoints) - 1)
            segment = interpolate_great_circle(waypoints[i], waypoints[i + 1], segment_points)
            if i > 0:
                segment = segment[1:]
            coordinates.extend(segment)
    else:
        start = (origin_data["lat"], origin_data["lon"])
        end = (dest_data["lat"], dest_data["lon"])
        coordinates = interpolate_great_circle(start, end, n_points)

    # deflection-based land avoidance
    if not validate_ocean_route(coordinates):
        _start = (origin_data["lat"], origin_data["lon"])
        _end = (dest_data["lat"], dest_data["lon"])
        found = False
        for deviation in (8.0, 15.0):
            for shift in (deviation, -deviation):
                candidate = _build_deflected_route(_start, _end, shift, n_points)
                if validate_ocean_route(candidate):
                    coordinates = candidate
                    found = True
                    break
            if found:
                break

    return coordinates


# Predefined routes for the Existing Routes page
PREDEFINED_ROUTES = [
    {
        "id": "route_1",
        "name": "Dubai → Singapore",
        "origin": "Dubai",
        "destination": "Singapore",
        "description": "Major trade route through Indian Ocean and Strait of Malacca"
    },
    {
        "id": "route_2",
        "name": "Rotterdam → Shanghai",
        "origin": "Rotterdam",
        "destination": "Shanghai",
        "description": "Europe-Asia trade route via Suez Canal and South China Sea"
    },
    {
        "id": "route_3",
        "name": "Los Angeles → Tokyo",
        "origin": "Los Angeles",
        "destination": "Tokyo",
        "description": "Trans-Pacific route connecting US West Coast to East Asia"
    },
    {
        "id": "route_4",
        "name": "Dubai → Jeddah",
        "origin": "Dubai",
        "destination": "Jeddah",
        "description": "Red Sea route through Gulf of Aden"
    },
]


def _apply_land_avoidance(
    coords: List[Tuple[float, float]],
    start: Tuple[float, float],
    end: Tuple[float, float],
    n_points: int,
) -> List[Tuple[float, float]]:
    """Validate *coords* and, if they cross land, try mid-ocean deflections.

    Uses the same ±8° / ±15° deviation cascade as ``generate_route``.
    Returns the first valid ocean-only route found, or the original if all
    alternatives still cross land.
    """
    if validate_ocean_route(coords):
        return coords
    logger.info("Land intersection in route; trying mid-ocean waypoint alternatives.")
    for deviation in (8.0, 15.0):
        for shift in (deviation, -deviation):
            candidate = _build_deflected_route(start, end, shift, n_points)
            if validate_ocean_route(candidate):
                logger.info("Land avoidance success: lat_shift=%.1f", shift)
                return candidate
    logger.warning("All mid-ocean alternatives still cross land; keeping original.")
    return coords


def _offset_coordinates(
    coordinates: List[Tuple[float, float]], lat_offset: float
) -> List[Tuple[float, float]]:
    """Shift interior waypoints by a latitude offset (keeps endpoints fixed)."""
    if len(coordinates) <= 2:
        return coordinates
    result = [coordinates[0]]
    for lat, lon in coordinates[1:-1]:
        # Taper the offset near the endpoints using a sine window
        idx = coordinates.index((lat, lon)) if (lat, lon) in coordinates else 0
        t = idx / max(len(coordinates) - 1, 1)
        taper = math.sin(t * math.pi)  # 0 at ends, 1 in the middle
        result.append((round(lat + lat_offset * taper, 4), round(lon, 4)))
    result.append(coordinates[-1])
    return result


def generate_alternative_routes(
    origin: str, destination: str, n_points: int = 50
) -> Dict[str, List[Tuple[float, float]]]:
    """Generate fastest, safest, and balanced route coordinate sets.

    Each route is computed via A* on the ocean grid with a different cost
    function, guaranteeing all three alternatives stay over water.

    Falls back to the legacy approach when geospatial deps are missing.
    """
    origin_data = PORTS[origin]
    dest_data = PORTS[destination]
    olat, olon = origin_data["lat"], origin_data["lon"]
    dlat, dlon = dest_data["lat"], dest_data["lon"]
    tp = max(n_points, 40)

    if _GEOSPATIAL_AVAILABLE:
        from ocean_grid import find_ocean_route, find_ocean_route_via_waypoints, ensure_grid
        ensure_grid()

        corridor_wps = _get_corridor_for_pair(origin, destination)

        def _astar_route(m):
            if corridor_wps:
                return find_ocean_route_via_waypoints(
                    olat, olon, dlat, dlon,
                    waypoints=corridor_wps, mode=m, target_points=tp,
                )
            return find_ocean_route(olat, olon, dlat, dlon, mode=m, target_points=tp)

        fastest  = _astar_route("fastest")
        safest   = _astar_route("safest")
        balanced = _astar_route("balanced")

        # Fall back per-route if A* found no path
        _fb = lambda: _legacy_route_coords(origin, destination, n_points)
        return {
            "fastest":  fastest  if fastest  is not None else _fb(),
            "safest":   safest   if safest   is not None else _fb(),
            "balanced": balanced if balanced is not None else _fb(),
        }

    # Legacy fallback (no geospatial deps)
    from route_optimizer import generate_safest_route
    from risk_engine import calculate_route_metrics

    _start = (olat, olon)
    _end   = (dlat, dlon)

    base_route = generate_route(origin, destination, n_points)
    fastest_coords = _apply_land_avoidance(base_route["coordinates"], _start, _end, n_points)

    safest_data = generate_safest_route(origin, destination)
    safest_coords = _apply_land_avoidance(safest_data["coordinates"], _start, _end, n_points)

    north_coords = _offset_coordinates(fastest_coords, 3.0)
    south_coords = _offset_coordinates(fastest_coords, -3.0)
    candidates = [("gc", fastest_coords), ("north", north_coords), ("south", south_coords)]
    best_coords, best_cost = fastest_coords, float("inf")
    for _, coords in candidates:
        m = calculate_route_metrics(coords)
        cost = 0.6 * (m["risk_score"] / 100.0) + 0.4 * (m["duration_hours"] / 1000.0)
        if cost < best_cost:
            best_coords, best_cost = coords, cost
    best_coords = _apply_land_avoidance(best_coords, _start, _end, n_points)

    return {
        "fastest":  fastest_coords,
        "safest":   safest_coords,
        "balanced": best_coords,
    }


def get_predefined_routes() -> List[Dict]:
    """Return predefined routes with full route data."""
    routes = []
    for route_info in PREDEFINED_ROUTES:
        route_data = generate_route(route_info["origin"], route_info["destination"])
        route_data.update({
            "id": route_info["id"],
            "name": route_info["name"],
            "description": route_info["description"],
        })
        routes.append(route_data)
    return routes
