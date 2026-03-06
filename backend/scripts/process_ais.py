"""
AIS Vessel Tracking Data Processing Pipeline
=============================================
Processes a large AIS CSV (~715 MB) in chunks to extract:
  1. Per-vessel shipping routes  → shipping_routes.geojson
  2. Traffic-density heatmap     → traffic_density.json

Region of interest (Arabian Sea / Indian Ocean / Malacca / Singapore):
  Latitude  -10 … 35
  Longitude  40 … 120
"""

import json
import logging
import math
import os
import sys
from collections import defaultdict
from pathlib import Path

import pandas as pd

# ── Logging ──────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(message)s",
    datefmt="%H:%M:%S",
)
log = logging.getLogger(__name__)

# ── Paths ────────────────────────────────────────────────────────────
AIS_CSV = Path(r"C:\Users\riyan\Downloads\ais-2025-01-01.csv\ais-2025-01-01.csv")
OUTPUT_DIR = Path(__file__).resolve().parent.parent / "data" / "processed"
ROUTES_FILE = OUTPUT_DIR / "shipping_routes.geojson"
DENSITY_FILE = OUTPUT_DIR / "traffic_density.json"

# ── Processing parameters ────────────────────────────────────────────
CHUNK_SIZE = 500_000          # rows per chunk
KEEP_COLS = [
    "mmsi", "base_date_time", "latitude", "longitude",
    "sog", "cog", "vessel_type",
]
# Region covers actual AIS data extent (US waters, Gulf of Mexico, Caribbean)
# plus Arabian Sea / Indian Ocean corridor for route-engine compatibility
REGIONS = [
    {"lat": (-10.0, 55.0), "lon": (-170.0, -60.0)},   # Americas / US waters
    {"lat": (-10.0, 35.0), "lon": (40.0, 120.0)},      # Arabian Sea → Singapore
]
MIN_ROUTE_POINTS = 3          # drop vessels with fewer fixes
GRID_RESOLUTION = 0.5         # degrees per grid cell for heatmap


def load_and_filter(csv_path: Path):
    """Read AIS CSV in chunks, keep relevant columns, filter to region."""
    log.info("Reading %s in chunks of %s rows …", csv_path, f"{CHUNK_SIZE:,}")

    vessels: dict[int, list] = defaultdict(list)   # mmsi → [(time, lon, lat), …]
    density: dict[tuple, int] = defaultdict(int)   # (grid_lat, grid_lon) → count
    total_rows = 0
    kept_rows = 0

    reader = pd.read_csv(
        csv_path,
        chunksize=CHUNK_SIZE,
        usecols=KEEP_COLS,
        dtype={
            "mmsi": "int64",
            "latitude": "float64",
            "longitude": "float64",
            "sog": "float64",
            "cog": "float64",
            "vessel_type": "str",
        },
        parse_dates=["base_date_time"],
        low_memory=False,
    )

    for chunk_num, chunk in enumerate(reader, start=1):
        total_rows += len(chunk)

        # ── geographic filter (union of all defined regions) ──
        mask = pd.Series(False, index=chunk.index)
        for rgn in REGIONS:
            mask |= (
                (chunk["latitude"] >= rgn["lat"][0])
                & (chunk["latitude"] <= rgn["lat"][1])
                & (chunk["longitude"] >= rgn["lon"][0])
                & (chunk["longitude"] <= rgn["lon"][1])
            )
        filtered = chunk.loc[mask]
        kept_rows += len(filtered)

        # ── group by vessel (mmsi) ──
        for row in filtered.itertuples(index=False):
            mmsi = int(row.mmsi)
            vessels[mmsi].append((
                str(row.base_date_time),
                float(row.longitude),
                float(row.latitude),
            ))

            # ── heatmap grid bucket ──
            glat = math.floor(row.latitude / GRID_RESOLUTION) * GRID_RESOLUTION
            glon = math.floor(row.longitude / GRID_RESOLUTION) * GRID_RESOLUTION
            density[(glat, glon)] += 1

        log.info(
            "  chunk %3d  |  rows read: %s  |  kept: %s  |  vessels so far: %s",
            chunk_num,
            f"{total_rows:>10,}",
            f"{kept_rows:>10,}",
            f"{len(vessels):,}",
        )

    log.info(
        "Finished reading.  Total rows: %s  |  Kept: %s  |  Unique vessels: %s",
        f"{total_rows:,}", f"{kept_rows:,}", f"{len(vessels):,}",
    )
    return vessels, density


def build_routes_geojson(vessels: dict) -> dict:
    """Convert per-vessel coordinate lists into a GeoJSON FeatureCollection."""
    features = []
    skipped = 0
    for mmsi, fixes in vessels.items():
        if len(fixes) < MIN_ROUTE_POINTS:
            skipped += 1
            continue
        # Sort by timestamp for correct route ordering
        fixes.sort(key=lambda f: f[0])
        coordinates = [[lon, lat] for (_ts, lon, lat) in fixes]
        features.append({
            "type": "Feature",
            "properties": {"mmsi": mmsi, "points": len(coordinates)},
            "geometry": {"type": "LineString", "coordinates": coordinates},
        })

    log.info(
        "Routes: %s LineStrings  |  skipped %s vessels (< %d points)",
        f"{len(features):,}", f"{skipped:,}", MIN_ROUTE_POINTS,
    )
    return {"type": "FeatureCollection", "features": features}


def build_density_json(density: dict) -> list:
    """Convert grid-cell counts into a flat JSON array for heatmap rendering."""
    cells = []
    for (glat, glon), count in density.items():
        cells.append({
            "lat": round(glat + GRID_RESOLUTION / 2, 4),
            "lon": round(glon + GRID_RESOLUTION / 2, 4),
            "count": count,
        })
    cells.sort(key=lambda c: c["count"], reverse=True)
    log.info("Density grid: %s cells", f"{len(cells):,}")
    return cells


def main():
    if not AIS_CSV.exists():
        log.error("AIS CSV not found: %s", AIS_CSV)
        sys.exit(1)

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    # ── Step 1-4: load, filter, group ──
    vessels, density = load_and_filter(AIS_CSV)

    # ── Step 5: save routes GeoJSON ──
    geojson = build_routes_geojson(vessels)
    with open(ROUTES_FILE, "w", encoding="utf-8") as f:
        json.dump(geojson, f)
    size_mb = ROUTES_FILE.stat().st_size / (1024 * 1024)
    log.info("Saved routes  → %s  (%.1f MB)", ROUTES_FILE, size_mb)

    # ── Step 6: save density JSON ──
    density_data = build_density_json(density)
    with open(DENSITY_FILE, "w", encoding="utf-8") as f:
        json.dump(density_data, f)
    size_mb = DENSITY_FILE.stat().st_size / (1024 * 1024)
    log.info("Saved density → %s  (%.1f MB)", DENSITY_FILE, size_mb)

    log.info("Pipeline complete.")


if __name__ == "__main__":
    main()
