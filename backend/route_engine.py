"""
VoyageRisk AI - Route Engine
Generates maritime routes between ports using coordinate interpolation.
"""

import math
import numpy as np
from typing import List, Dict, Tuple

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
    """Generate a maritime route between two ports."""
    if origin not in PORTS or destination not in PORTS:
        raise ValueError(f"Unknown port. Available ports: {list(PORTS.keys())}")

    origin_data = PORTS[origin]
    dest_data = PORTS[destination]

    # Check for predefined waypoints
    key = (origin, destination)
    reverse_key = (destination, origin)

    if key in MARITIME_WAYPOINTS:
        waypoints = MARITIME_WAYPOINTS[key]
    elif reverse_key in MARITIME_WAYPOINTS:
        waypoints = list(reversed(MARITIME_WAYPOINTS[reverse_key]))
    else:
        waypoints = None

    # Generate route coordinates
    if waypoints:
        coordinates = []
        for i in range(len(waypoints) - 1):
            segment_points = n_points // (len(waypoints) - 1)
            segment = interpolate_great_circle(waypoints[i], waypoints[i + 1], segment_points)
            if i > 0:
                segment = segment[1:]  # Avoid duplicate points
            coordinates.extend(segment)
    else:
        # Direct great circle interpolation
        start = (origin_data["lat"], origin_data["lon"])
        end = (dest_data["lat"], dest_data["lon"])
        coordinates = interpolate_great_circle(start, end, n_points)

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
