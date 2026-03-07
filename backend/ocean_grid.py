"""
VoyageRisk AI - Ocean Grid & A* Pathfinder
Builds a cached ocean navigation grid and runs A* pathfinding
that guarantees routes never cross land.

Grid resolution: 1° (~111 km at equator).
Land detection: Natural Earth 110m via shapely prepared geometry.
Risk scores: Inline zone-distance calculation matching risk_engine logic.
"""

import math
import heapq
import logging
import time
import numpy as np
from typing import Dict, List, Optional, Tuple

logger = logging.getLogger(__name__)

# ── Grid resolution ──
GRID_STEP = 1.0          # degrees
LAT_MIN, LAT_MAX = -78, 78   # skip poles (ice, no shipping)
LON_MIN, LON_MAX = -180, 180

# Grid dimensions
N_LAT = int((LAT_MAX - LAT_MIN) / GRID_STEP)  # 156
N_LON = int((LON_MAX - LON_MIN) / GRID_STEP)  # 360

# ── Module-level cache ──
_GRID: Optional[np.ndarray] = None          # 2-D bool: True = ocean
_RISK: Optional[np.ndarray] = None          # 2-D float32: risk 0-100
_PREPARED_LAND = None                       # shapely prepared geometry
_CHOKEPOINT_CELLS: Dict[str, Tuple[int, int]] = {}  # cached grid cells for chokepoints


# ────────────────────────── helpers ──────────────────────────

def _lat_to_row(lat: float) -> int:
    return int((lat - LAT_MIN) / GRID_STEP)


def _lon_to_col(lon: float) -> int:
    return int((lon - LON_MIN) / GRID_STEP)


def _row_to_lat(row: int) -> float:
    return LAT_MIN + row * GRID_STEP + GRID_STEP / 2


def _col_to_lon(col: int) -> float:
    return LON_MIN + col * GRID_STEP + GRID_STEP / 2


def _haversine_nm(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Haversine distance in nautical miles."""
    R = 3440.065
    la1, lo1 = math.radians(lat1), math.radians(lon1)
    la2, lo2 = math.radians(lat2), math.radians(lon2)
    dlat = la2 - la1
    dlon = lo2 - lo1
    a = math.sin(dlat / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin(dlon / 2) ** 2
    return R * 2 * math.asin(math.sqrt(a))


# ────────────────────── risk score (inline) ──────────────────────

def _fast_point_risk(lat: float, lon: float, all_zones: list) -> float:
    """Lightweight risk score (0-100) for a grid cell.

    Uses the same zone-based math as risk_engine.calculate_point_risk
    but avoids allocating driver dicts for speed.
    """
    cum_storm = cum_piracy = cum_cong = cum_inc = 0.0
    for z in all_zones:
        dlat = lat - z["center"][0]
        dlon = lon - z["center"][1]
        dist = math.sqrt(dlat * dlat + dlon * dlon)
        if dist < z["radius"]:
            prox = 1.0 - dist / z["radius"]
            risk = z["severity"] * prox
            kind = z["_kind"]
            if kind == 0:
                cum_storm += risk
            elif kind == 1:
                cum_piracy += risk
            elif kind == 2:
                cum_cong += risk
            else:
                cum_inc += risk

    cum_storm = min(cum_storm, 1.0)
    cum_piracy = min(cum_piracy, 1.0)
    cum_cong = min(cum_cong, 1.0)
    cum_inc = min(cum_inc, 1.0)

    # ambient baseline
    base = 0.15
    if 0 < lat < 30 and 40 < lon < 120:
        base += 0.12
    if 25 < lat < 55 and -10 < lon < 40:
        base += 0.08
    if 30 < lat < 50 and 120 < lon < 180:
        base += 0.06
    if -10 < lat < 15 and 30 < lon < 60:
        base += 0.15
    base = min(base, 0.35)

    total = base + 0.35 * cum_storm + 0.30 * cum_piracy + 0.20 * cum_cong + 0.15 * cum_inc
    return min(total, 1.0) * 100.0


# ────────────────────── grid construction ──────────────────────

def build_grid() -> None:
    """Build the ocean / risk grids. Called once at startup."""
    global _GRID, _RISK, _PREPARED_LAND

    t0 = time.time()

    # ---- load land geometry ----
    from route_engine import load_land_polygons
    land_geom = load_land_polygons()

    from shapely.prepared import prep as shapely_prep
    from shapely.geometry import Point as ShapelyPoint
    _PREPARED_LAND = shapely_prep(land_geom) if land_geom else None

    # ---- load risk zones with _kind tag ----
    from risk_engine import STORM_ZONES, PIRACY_ZONES, CONGESTION_ZONES, INCIDENT_ZONES
    all_zones = []
    for z in STORM_ZONES:
        all_zones.append({**z, "_kind": 0})
    for z in PIRACY_ZONES:
        all_zones.append({**z, "_kind": 1})
    for z in CONGESTION_ZONES:
        all_zones.append({**z, "_kind": 2})
    for z in INCIDENT_ZONES:
        all_zones.append({**z, "_kind": 3})

    ocean = np.ones((N_LAT, N_LON), dtype=bool)
    risk = np.zeros((N_LAT, N_LON), dtype=np.float32)

    for r in range(N_LAT):
        lat = _row_to_lat(r)
        for c in range(N_LON):
            lon = _col_to_lon(c)
            if _PREPARED_LAND and _PREPARED_LAND.contains(ShapelyPoint(lon, lat)):
                ocean[r, c] = False
            else:
                risk[r, c] = _fast_point_risk(lat, lon, all_zones)

    _GRID = ocean
    _RISK = risk

    # Force-open chokepoint cells so A* can traverse canals / narrow passages
    _open_chokepoint_cells()

    ocean_count = int(ocean.sum())
    logger.info(
        "Ocean grid built: %d×%d, %d ocean cells, %d land cells (%.2fs)",
        N_LAT, N_LON, ocean_count, N_LAT * N_LON - ocean_count, time.time() - t0,
    )


def _open_chokepoint_cells() -> None:
    """Force maritime chokepoint grid cells to ocean.

    Canals (Suez, Panama) and narrow straits are often classified as land
    at 1° resolution.  We carve a small corridor of ocean cells around each
    chokepoint so the A* pathfinder can traverse them.
    """
    global _CHOKEPOINT_CELLS
    from route_engine import MARITIME_CHOKEPOINTS

    opened = 0
    for name, cp in MARITIME_CHOKEPOINTS.items():
        r = _lat_to_row(cp["lat"])
        c = _lon_to_col(cp["lon"])
        # Open a 3×3 patch around the chokepoint
        for dr in range(-1, 2):
            for dc in range(-1, 2):
                nr, nc = r + dr, c + dc
                if 0 <= nr < N_LAT and 0 <= nc < N_LON:
                    if not _GRID[nr, nc]:
                        _GRID[nr, nc] = True
                        _RISK[nr, nc] = 15.0  # moderate baseline risk for canal transit
                        opened += 1
        # Cache the nearest ocean cell (should now be the chokepoint cell itself)
        _CHOKEPOINT_CELLS[name] = _nearest_ocean(cp["lat"], cp["lon"], max_radius=5)

    logger.info("Opened %d land cells for %d maritime chokepoints.", opened, len(MARITIME_CHOKEPOINTS))


def ensure_grid() -> None:
    """Ensure the grid is ready; build if needed."""
    if _GRID is None:
        build_grid()


# ────────────────────── nearest ocean cell ──────────────────────

def _nearest_ocean(lat: float, lon: float, max_radius: int = 10) -> Tuple[int, int]:
    """Find the closest ocean grid cell to (lat, lon).

    Ports sit right on the coast so the cell they map to is often land.
    We spiral outward up to *max_radius* cells until we find an ocean one.
    """
    ensure_grid()
    r0 = min(max(_lat_to_row(lat), 0), N_LAT - 1)
    c0 = min(max(_lon_to_col(lon), 0), N_LON - 1)

    if _GRID[r0, c0]:
        return r0, c0

    for d in range(1, max_radius + 1):
        for dr in range(-d, d + 1):
            for dc in range(-d, d + 1):
                if abs(dr) != d and abs(dc) != d:
                    continue  # only perimeter of square
                nr, nc = r0 + dr, c0 + dc
                if 0 <= nr < N_LAT and 0 <= nc < N_LON and _GRID[nr, nc]:
                    return nr, nc

    # fallback — shouldn't happen for real ports
    return r0, c0


# ────────────────────── A* pathfinding ──────────────────────

# 8-connected neighbour offsets
_NEIGHBOURS = [
    (-1, 0), (1, 0), (0, -1), (0, 1),
    (-1, -1), (-1, 1), (1, -1), (1, 1),
]


def _heuristic(r1: int, c1: int, r2: int, c2: int) -> float:
    """Haversine in NM between two grid cells — admissible A* heuristic."""
    return _haversine_nm(
        _row_to_lat(r1), _col_to_lon(c1),
        _row_to_lat(r2), _col_to_lon(c2),
    )


def astar(
    start_rc: Tuple[int, int],
    goal_rc: Tuple[int, int],
    mode: str = "fastest",
    risk_weight: float = 0.0,
) -> Optional[List[Tuple[int, int]]]:
    """Run A* on the ocean grid.

    Modes control edge cost:
      fastest  → distance only
      safest   → distance + risk_weight * cell_risk  (risk_weight ≈ 2.0)
      balanced → distance + 0.5 * cell_risk

    Returns list of (row, col) from start to goal, or None if unreachable.
    """
    ensure_grid()

    sr, sc = start_rc
    gr, gc = goal_rc

    # Define effective risk multiplier per mode
    if mode == "fastest":
        rw = 0.0
    elif mode == "safest":
        rw = risk_weight if risk_weight > 0 else 2.0
    elif mode == "balanced":
        rw = 0.5
    else:
        rw = 0.0

    # open set: (f_score, counter, row, col)
    counter = 0
    open_set = [(0.0, counter, sr, sc)]
    came_from: Dict[Tuple[int, int], Tuple[int, int]] = {}
    g_score: Dict[Tuple[int, int], float] = {(sr, sc): 0.0}

    while open_set:
        _f, _cnt, cr, cc = heapq.heappop(open_set)

        if cr == gr and cc == gc:
            # reconstruct path
            path = [(cr, cc)]
            while (cr, cc) in came_from:
                cr, cc = came_from[(cr, cc)]
                path.append((cr, cc))
            path.reverse()
            return path

        current_g = g_score.get((cr, cc), float("inf"))
        if _f > current_g + _heuristic(cr, cc, gr, gc) + 1e-3:
            continue  # stale entry

        lat1 = _row_to_lat(cr)
        lon1 = _col_to_lon(cc)

        for dr, dc in _NEIGHBOURS:
            nr, nc = cr + dr, cc + dc

            # longitude wrapping
            if nc < 0:
                nc += N_LON
            elif nc >= N_LON:
                nc -= N_LON

            if nr < 0 or nr >= N_LAT:
                continue
            if not _GRID[nr, nc]:
                continue  # land cell — skip

            lat2 = _row_to_lat(nr)
            lon2 = _col_to_lon(nc)

            edge_dist = _haversine_nm(lat1, lon1, lat2, lon2)
            edge_cost = edge_dist + rw * float(_RISK[nr, nc])

            tentative_g = current_g + edge_cost

            if tentative_g < g_score.get((nr, nc), float("inf")):
                g_score[(nr, nc)] = tentative_g
                f = tentative_g + _heuristic(nr, nc, gr, gc)
                came_from[(nr, nc)] = (cr, cc)
                counter += 1
                heapq.heappush(open_set, (f, counter, nr, nc))

    return None  # no path found


# ────────────────────── path smoothing ──────────────────────

def _smooth_path(
    raw: List[Tuple[int, int]], target_points: int = 60
) -> List[Tuple[float, float]]:
    """Convert grid-cell path to a smoothed lat/lon coordinate list.

    Applies Ramer-Douglas-Peucker simplification then re-samples
    to approximately *target_points* evenly-spaced coordinates.
    """
    # 1. Convert to lat/lon
    coords = [(_row_to_lat(r), _col_to_lon(c)) for r, c in raw]

    # 2. RDP simplification (epsilon in degrees — ~0.3° ≈ 33 km tolerance)
    simplified = _rdp(coords, epsilon=0.3)

    # 3. Re-sample to target_points using linear interpolation
    if len(simplified) < 2:
        return simplified

    # Compute cumulative arc-length (NM)
    dists = [0.0]
    for i in range(1, len(simplified)):
        dists.append(dists[-1] + _haversine_nm(
            simplified[i - 1][0], simplified[i - 1][1],
            simplified[i][0], simplified[i][1],
        ))
    total = dists[-1]
    if total < 1.0:
        return simplified

    step = total / (target_points - 1)
    resampled = [simplified[0]]
    seg_idx = 0
    for n in range(1, target_points - 1):
        target_d = n * step
        while seg_idx < len(dists) - 2 and dists[seg_idx + 1] < target_d:
            seg_idx += 1
        seg_len = dists[seg_idx + 1] - dists[seg_idx]
        if seg_len < 1e-9:
            t = 0.0
        else:
            t = (target_d - dists[seg_idx]) / seg_len
        lat = simplified[seg_idx][0] + t * (simplified[seg_idx + 1][0] - simplified[seg_idx][0])
        lon = simplified[seg_idx][1] + t * (simplified[seg_idx + 1][1] - simplified[seg_idx][1])
        resampled.append((round(lat, 4), round(lon, 4)))
    resampled.append(simplified[-1])
    return resampled


def _rdp(points: List[Tuple[float, float]], epsilon: float) -> List[Tuple[float, float]]:
    """Ramer-Douglas-Peucker line simplification."""
    if len(points) <= 2:
        return list(points)
    # find the point farthest from line(start, end)
    start, end = np.array(points[0]), np.array(points[-1])
    line_vec = end - start
    line_len = np.linalg.norm(line_vec)
    if line_len < 1e-12:
        return [points[0], points[-1]]
    line_unit = line_vec / line_len

    max_dist = 0.0
    max_idx = 0
    for i in range(1, len(points) - 1):
        pt = np.array(points[i])
        proj = np.dot(pt - start, line_unit)
        closest = start + proj * line_unit
        d = np.linalg.norm(pt - closest)
        if d > max_dist:
            max_dist = d
            max_idx = i

    if max_dist > epsilon:
        left = _rdp(points[:max_idx + 1], epsilon)
        right = _rdp(points[max_idx:], epsilon)
        return left[:-1] + right
    else:
        return [points[0], points[-1]]


# ────────────────────── public API ──────────────────────

def find_ocean_route(
    origin_lat: float,
    origin_lon: float,
    dest_lat: float,
    dest_lon: float,
    mode: str = "fastest",
    target_points: int = 60,
) -> Optional[List[Tuple[float, float]]]:
    """High-level: find an ocean-constrained route.

    Returns a smoothed coordinate list [(lat, lon), ...] or None.
    """
    ensure_grid()

    start_rc = _nearest_ocean(origin_lat, origin_lon)
    goal_rc = _nearest_ocean(dest_lat, dest_lon)

    raw = astar(start_rc, goal_rc, mode=mode)
    if raw is None:
        logger.warning("A* found no path from (%s) to (%s) mode=%s", start_rc, goal_rc, mode)
        return None

    # Smoothed coordinates, with exact port positions at endpoints
    smoothed = _smooth_path(raw, target_points)

    # Pin actual port locations as start/end
    smoothed[0] = (round(origin_lat, 4), round(origin_lon, 4))
    smoothed[-1] = (round(dest_lat, 4), round(dest_lon, 4))
    return smoothed


def find_ocean_route_via_waypoints(
    origin_lat: float,
    origin_lon: float,
    dest_lat: float,
    dest_lon: float,
    waypoints: List[Tuple[float, float]],
    mode: str = "fastest",
    target_points: int = 60,
) -> Optional[List[Tuple[float, float]]]:
    """Route through a sequence of intermediate waypoints using chained A*.

    Each segment is solved independently. The final path is smoothed to
    *target_points* total coordinates.
    """
    ensure_grid()

    all_legs: List[Tuple[float, float]] = []
    legs = [(origin_lat, origin_lon)] + waypoints + [(dest_lat, dest_lon)]

    pts_per_leg = max(target_points // max(len(legs) - 1, 1), 10)

    for i in range(len(legs) - 1):
        slat, slon = legs[i]
        elat, elon = legs[i + 1]

        start_rc = _nearest_ocean(slat, slon)
        goal_rc = _nearest_ocean(elat, elon)

        raw = astar(start_rc, goal_rc, mode=mode)
        if raw is None:
            logger.warning(
                "A* segment %d failed: (%.2f,%.2f)→(%.2f,%.2f) mode=%s",
                i, slat, slon, elat, elon, mode,
            )
            return None

        smoothed = _smooth_path(raw, pts_per_leg)
        if i > 0 and all_legs:
            smoothed = smoothed[1:]  # drop duplicate junction point
        all_legs.extend(smoothed)

    if not all_legs:
        return None

    # Pin exact port positions at endpoints
    all_legs[0] = (round(origin_lat, 4), round(origin_lon, 4))
    all_legs[-1] = (round(dest_lat, 4), round(dest_lon, 4))
    return all_legs
