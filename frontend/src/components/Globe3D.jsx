import { useEffect, useRef, useMemo, useState, useCallback } from 'react'
import { Viewer, Entity, PolylineGraphics, Globe, CameraFlyTo } from 'resium'
import {
  Cartesian3,
  Cartographic,
  Color,
  PolylineGlowMaterialProperty,
  NearFarScalar,
  HeightReference,
  EllipsoidTerrainProvider,
  UrlTemplateImageryProvider,
  EllipsoidGeodesic,
} from 'cesium'
import 'cesium/Build/Cesium/Widgets/widgets.css'

/* ── Port coordinates [lat, lon] ── */
const PORTS = {
  Dubai:         [25.276,  55.296],
  Singapore:     [ 1.264, 103.822],
  Rotterdam:     [51.923,   4.479],
  Shanghai:      [31.230, 121.474],
  'Los Angeles': [33.741,-118.265],
  Tokyo:         [35.653, 139.839],
  Mumbai:        [18.939,  72.835],
  'Cape Town':  [-33.907,  18.417],
  'New York':    [40.689, -74.045],
  Hamburg:       [53.546,   9.966],
  Busan:         [35.095, 129.010],
  Jeddah:        [21.517,  39.165],
}

/* ── Predefined shipping routes as start/end pairs [longitude, latitude] ── */
const PREDEFINED_ROUTES = [
  { name: 'Dubai → Singapore',       color: '#00C2FF', start: [55.296, 25.276],  end: [103.822, 1.264] },
  { name: 'Rotterdam → Singapore',   color: '#22c55e', start: [4.479, 51.923],   end: [103.822, 1.264] },
  { name: 'Shanghai → Los Angeles',  color: '#a855f7', start: [121.474, 31.230], end: [-118.265, 33.741] },
  { name: 'Tokyo → Dubai',           color: '#eab308', start: [139.839, 35.653], end: [55.296, 25.276] },
  { name: 'Mumbai → Singapore',      color: '#f43f5e', start: [72.835, 18.939],  end: [103.822, 1.264] },
]

/* ── Risk zone definitions ── */
const RISK_ZONES = [
  // Storm zones (orange)
  { center:[15.0,62.0],  radius:500000, type:'storm',      name:'Arabian Sea Cyclone Belt' },
  { center:[20.0,135.0], radius:600000, type:'storm',      name:'Western Pacific Typhoon Belt' },
  { center:[25.0,-55.0], radius:500000, type:'storm',      name:'North Atlantic Hurricane Zone' },
  { center:[15.0,88.0],  radius:450000, type:'storm',      name:'Bay of Bengal Cyclone Zone' },
  // Piracy zones (red)
  { center:[12.0,48.0],  radius:400000, type:'piracy',     name:'Gulf of Aden' },
  { center:[4.0,3.0],    radius:500000, type:'piracy',     name:'Gulf of Guinea' },
  { center:[14.0,42.5],  radius:300000, type:'piracy',     name:'Red Sea / Bab el-Mandeb' },
  { center:[1.5,106.0],  radius:250000, type:'piracy',     name:'Malacca Strait' },
  // Congestion zones (purple)
  { center:[1.3,103.8],  radius:200000, type:'congestion', name:'Singapore Strait' },
  { center:[30.5,32.3],  radius:180000, type:'congestion', name:'Suez Canal' },
  { center:[26.5,56.0],  radius:200000, type:'congestion', name:'Strait of Hormuz' },
  { center:[31.2,121.5], radius:200000, type:'congestion', name:'Shanghai Port Area' },
]

/* Zone type → Cesium colours */
const ZONE_FILL = {
  storm:      Color.fromCssColorString('#f97316').withAlpha(0.18),
  piracy:     Color.fromCssColorString('#ef4444').withAlpha(0.22),
  congestion: Color.fromCssColorString('#a855f7').withAlpha(0.18),
}
const ZONE_OUTLINE = {
  storm:      Color.fromCssColorString('#f97316').withAlpha(0.5),
  piracy:     Color.fromCssColorString('#ef4444').withAlpha(0.6),
  congestion: Color.fromCssColorString('#a855f7').withAlpha(0.5),
}

/**
 * createCurvedRoute — Generates a smooth 3D arc between two points on the globe,
 * producing the "airline route map" visual effect.
 *
 * @param {number[]} start    — [longitude, latitude] of the origin port
 * @param {number[]} end      — [longitude, latitude] of the destination port
 * @param {number}   segments — Number of interpolation points along the arc (max 80)
 * @param {number}   height   — Maximum arc height in meters at the midpoint (default 250000)
 * @returns {Cartesian3[]} Array of Cartesian3 positions forming the curved arc
 *
 * Great-circle interpolation:
 *   A great circle is the shortest path between two points on a sphere (or ellipsoid).
 *   Cesium's EllipsoidGeodesic computes this path on the WGS84 ellipsoid, giving
 *   accurate positions that follow Earth's curvature rather than straight lat/lon lines.
 *
 * Arc height calculation:
 *   The height follows a sinusoidal curve: h(t) = height × sin(π × t)
 *   - At t = 0 (start): sin(0) = 0        → height = 0
 *   - At t = 0.5 (midpoint): sin(π/2) = 1 → height = max (the peak of the arc)
 *   - At t = 1 (end): sin(π) = 0          → height = 0
 *   This creates a smooth, symmetric arc that rises and falls naturally.
 *
 * Cesium coordinate conversion:
 *   Intermediate positions are computed in radians (longitude, latitude) on the
 *   ellipsoid surface. Cartesian3.fromRadians converts these geodetic coordinates
 *   plus the arc altitude into ECEF (Earth-Centered, Earth-Fixed) Cartesian3 vectors
 *   that CesiumJS uses for 3D rendering.
 */
function createCurvedRoute(start, end, segments = 80, height = 250000) {
  // Convert [lon, lat] in degrees → Cartographic in radians for geodesic computation
  const startCartographic = Cartographic.fromDegrees(start[0], start[1])
  const endCartographic   = Cartographic.fromDegrees(end[0], end[1])

  // EllipsoidGeodesic computes the great-circle (geodesic) path on the WGS84 ellipsoid
  const geodesic = new EllipsoidGeodesic(startCartographic, endCartographic)

  const positions = []
  for (let i = 0; i <= segments; i++) {
    // Fraction along the route: 0.0 = start, 1.0 = end
    const t = i / segments

    // Interpolate position along the great-circle path between the two endpoints
    const point = geodesic.interpolateUsingFraction(t)

    // Arc height: sinusoidal curve peaking at the midpoint
    // sin(0) = 0 at start, sin(π/2) = 1 at midpoint, sin(π) = 0 at end
    const arcHeight = height * Math.sin(Math.PI * t)

    // Convert from geodetic radians (lon, lat, height) → Cartesian3 (ECEF x, y, z)
    positions.push(Cartesian3.fromRadians(point.longitude, point.latitude, arcHeight))
  }

  return positions
}

/**
 * Compute the geodesic midpoint between two [lon, lat] coordinates.
 * Used to fly the camera to the center of a selected route's arc.
 */
function getRouteMidpoint(start, end, height = 250000) {
  const startC = Cartographic.fromDegrees(start[0], start[1])
  const endC   = Cartographic.fromDegrees(end[0], end[1])
  const geo    = new EllipsoidGeodesic(startC, endC)
  const mid    = geo.interpolateUsingFraction(0.5)
  return Cartesian3.fromRadians(mid.longitude, mid.latitude, height + 4000000)
}

/* ── OSM imagery provider ── */
const osmImagery = new UrlTemplateImageryProvider({
  url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  maximumLevel: 18,
  credit: 'OpenStreetMap contributors',
})

/* ── Animated Vessel ──
   Travels along the curved Cartesian3 arc positions generated by createCurvedRoute. */
function AnimatedVessel({ positions }) {
  const [idx, setIdx] = useState(0)
  const timerRef = useRef(null)

  useEffect(() => {
    if (!positions || positions.length < 2) return
    setIdx(0)
    timerRef.current = setInterval(() => {
      setIdx(prev => (prev + 1) % positions.length)
    }, 120)
    return () => clearInterval(timerRef.current)
  }, [positions])

  if (!positions || positions.length < 2) return null

  return (
    <Entity
      position={positions[idx]}
      point={{
        pixelSize: 10,
        color: Color.fromCssColorString('#00C2FF'),
        outlineColor: Color.fromCssColorString('#00C2FF').withAlpha(0.3),
        outlineWidth: 6,
        scaleByDistance: new NearFarScalar(1e5, 1.5, 2e7, 0.5),
      }}
      label={{
        text: '\u25B2 Vessel',
        font: '11px sans-serif',
        fillColor: Color.fromCssColorString('#00C2FF'),
        pixelOffset: { x: 0, y: -18 },
        scaleByDistance: new NearFarScalar(1e5, 1.0, 1e7, 0.3),
        showBackground: true,
        backgroundColor: Color.fromCssColorString('#0B1220').withAlpha(0.8),
        backgroundPadding: { x: 6, y: 3 },
      }}
    />
  )
}

/* ── Route Selector Panel ── */
function RouteSelector({ routes, selectedIndex, onSelect }) {
  return (
    <div style={{
      position: 'absolute', top: 12, left: 12, zIndex: 10,
      display: 'flex', flexDirection: 'column', gap: 4,
    }}>
      {routes.map((route, i) => (
        <button
          key={i}
          onClick={() => onSelect(selectedIndex === i ? null : i)}
          style={{
            padding: '5px 12px',
            fontSize: 11,
            fontFamily: 'Inter, sans-serif',
            fontWeight: selectedIndex === i ? 700 : 400,
            color: selectedIndex === i ? '#0B1220' : route.color,
            backgroundColor: selectedIndex === i ? route.color : 'rgba(11,18,32,0.85)',
            border: `1px solid ${route.color}`,
            borderRadius: 6,
            cursor: 'pointer',
            transition: 'all 0.2s',
            whiteSpace: 'nowrap',
          }}
        >
          {route.name}
        </button>
      ))}
    </div>
  )
}

/* ──────────────────────────────────────────────
   Globe3D — main component
   ────────────────────────────────────────────── */
export default function Globe3D({
  riskSegments = [],
  stormZones = [],
  piracyZones = [],
  congestionZones = [],
  riskMarkers = [],
  routeCoordinates = [],
  fitBounds = null,
  showVessel = true,
}) {
  const viewerRef = useRef(null)
  const [selectedRoute, setSelectedRoute] = useState(null)

  /* ── Port entities ── */
  const portEntities = useMemo(() =>
    Object.entries(PORTS).map(([name, [lat, lon]]) => ({
      name,
      position: Cartesian3.fromDegrees(lon, lat, 500),
    })),
  [])

  /* ── Choose route set: API data > predefined ── */
  const activeRoutes = useMemo(() => {
    if (riskSegments?.length > 0) return []   // segments handled separately
    return PREDEFINED_ROUTES
  }, [riskSegments])

  /* ── Pre-compute curved arc positions for each route ── */
  const routeArcs = useMemo(() =>
    activeRoutes.map(route => createCurvedRoute(route.start, route.end, 80, 250000)),
  [activeRoutes])

  /* ── Build risk-segment polylines (arced) ── */
  const segmentEntities = useMemo(() => {
    if (!riskSegments?.length) return []
    const allCoords = riskSegments.map(s => s.start)
    allCoords.push(riskSegments.at(-1).end)
    let totalDist = 0
    for (let i = 1; i < allCoords.length; i++) {
      const dl = allCoords[i][0]-allCoords[i-1][0], dn = allCoords[i][1]-allCoords[i-1][1]
      totalDist += Math.sqrt(dl*dl+dn*dn)
    }
    const peak = Math.min(totalDist * 3500, 300000)
    const n = allCoords.length
    return riskSegments.map((seg, i) => {
      const t1 = i/(n-1), t2 = (i+1)/(n-1)
      const alt1 = peak * Math.sin(Math.PI * t1)
      const alt2 = peak * Math.sin(Math.PI * t2)
      return {
        key: 'seg-' + i,
        positions: [
          Cartesian3.fromDegrees(seg.start[1], seg.start[0], alt1),
          Cartesian3.fromDegrees(seg.end[1], seg.end[0], alt2),
        ],
        color: Color.fromCssColorString(seg.color).withAlpha(0.9),
      }
    })
  }, [riskSegments])

  /* ── Merge zone props + built-in defaults ── */
  const zoneEntities = useMemo(() => {
    const zones = []
    const add = (list, type) => {
      if (!list) return
      list.forEach((z, i) => {
        zones.push({
          key: type + '-dyn-' + i,
          position: Cartesian3.fromDegrees(z.center[1], z.center[0]),
          semiAxis: z.radius * 111000,
          fill: ZONE_FILL[type],
          outline: ZONE_OUTLINE[type],
          name: z.name,
        })
      })
    }
    RISK_ZONES.forEach((z, i) => {
      zones.push({
        key: z.type + '-' + i,
        position: Cartesian3.fromDegrees(z.center[1], z.center[0]),
        semiAxis: z.radius,
        fill: ZONE_FILL[z.type],
        outline: ZONE_OUTLINE[z.type],
        name: z.name,
      })
    })
    add(stormZones, 'storm')
    add(piracyZones, 'piracy')
    add(congestionZones, 'congestion')
    return zones
  }, [stormZones, piracyZones, congestionZones])

  /* ── Camera destination: fly to selected route midpoint or default view ── */
  const cameraTarget = useMemo(() => {
    if (selectedRoute !== null && activeRoutes[selectedRoute]) {
      const r = activeRoutes[selectedRoute]
      return getRouteMidpoint(r.start, r.end, 250000)
    }
    if (fitBounds?.length >= 2) {
      const midLat = (fitBounds[0][0] + fitBounds[1][0]) / 2
      const midLon = (fitBounds[0][1] + fitBounds[1][1]) / 2
      return Cartesian3.fromDegrees(midLon, midLat, 12000000)
    }
    return Cartesian3.fromDegrees(60, 20, 18000000)
  }, [fitBounds, selectedRoute, activeRoutes])

  /* ── Vessel arc positions: animate along selected (or first) route ── */
  const vesselPositions = useMemo(() => {
    if (riskSegments?.length > 0) {
      // Build a curved arc from full risk-segment chain
      const allCoords = riskSegments.map(s => s.start)
      allCoords.push(riskSegments.at(-1).end)
      const first = allCoords[0], last = allCoords[allCoords.length - 1]
      return createCurvedRoute([first[1], first[0]], [last[1], last[0]], 80, 250000)
    }
    const idx = selectedRoute !== null ? selectedRoute : 0
    return routeArcs[idx] || []
  }, [riskSegments, selectedRoute, routeArcs])

  /* ── Handle route selection ── */
  const handleRouteSelect = useCallback((idx) => {
    setSelectedRoute(idx)
  }, [])

  /* ── Hide Cesium default chrome after mount ── */
  useEffect(() => {
    const v = viewerRef.current?.cesiumElement
    if (!v) return
    v.scene.backgroundColor = Color.fromCssColorString('#0B1220')
    v.scene.globe.baseColor = Color.fromCssColorString('#0a1628')
    v.scene.globe.showGroundAtmosphere = true
    v.scene.globe.enableLighting = false
    v.scene.skyAtmosphere.show = true
    v.scene.fog.enabled = true
    v.scene.fog.density = 0.0002
    try { v.animation.container.style.display = 'none' } catch (_) {}
    try { v.timeline.container.style.display = 'none' } catch (_) {}
    try { v.bottomContainer.style.display = 'none' } catch (_) {}
  }, [])

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      {/* Route selector UI */}
      {activeRoutes.length > 1 && (
        <RouteSelector
          routes={activeRoutes}
          selectedIndex={selectedRoute}
          onSelect={handleRouteSelect}
        />
      )}

      <Viewer
        ref={viewerRef}
        full={false}
        style={{ width: '100%', height: '100%' }}
        timeline={false}
        animation={false}
        baseLayerPicker={false}
        geocoder={false}
        homeButton={false}
        sceneModePicker={false}
        navigationHelpButton={false}
        fullscreenButton={false}
        selectionIndicator={false}
        infoBox={false}
        terrainProvider={new EllipsoidTerrainProvider()}
        imageryProvider={osmImagery}
      >
        <Globe enableLighting={false} />
        <CameraFlyTo destination={cameraTarget} duration={1.5} />

        {/* ── Risk-coloured segments from API (arced) ── */}
        {segmentEntities.map(seg => (
          <Entity key={seg.key}>
            <PolylineGraphics
              positions={seg.positions}
              width={4}
              material={new PolylineGlowMaterialProperty({ glowPower: 0.3, color: seg.color })}
            />
          </Entity>
        ))}

        {/* ── Shipping routes — 3D curved arcs via createCurvedRoute ──
             Each route is rendered as a glowing polyline following the
             great-circle geodesic with a sinusoidal altitude arc.
             Selected route is highlighted; others are faded. */}
        {activeRoutes.map((route, ri) => {
          const arcPositions = routeArcs[ri]
          if (!arcPositions?.length) return null
          const isSelected = selectedRoute === ri
          const isFaded    = selectedRoute !== null && !isSelected
          const lineColor  = Color.fromCssColorString(route.color)
          const alpha      = isFaded ? 0.15 : 0.9
          const width      = isSelected ? 5 : 4
          return (
            <Entity key={'route-' + ri} name={route.name}>
              <PolylineGraphics
                positions={arcPositions}
                width={width}
                material={new PolylineGlowMaterialProperty({
                  glowPower: 0.25,
                  color: lineColor.withAlpha(alpha),
                })}
              />
            </Entity>
          )
        })}

        {/* ── Port markers ── */}
        {portEntities.map(port => (
          <Entity
            key={port.name}
            position={port.position}
            point={{
              pixelSize: 7,
              color: Color.fromCssColorString('#00C2FF'),
              outlineColor: Color.WHITE.withAlpha(0.4),
              outlineWidth: 1,
              scaleByDistance: new NearFarScalar(1e5, 1.5, 2e7, 0.6),
              heightReference: HeightReference.CLAMP_TO_GROUND,
            }}
            label={{
              text: port.name,
              font: '12px Inter, sans-serif',
              fillColor: Color.WHITE.withAlpha(0.85),
              pixelOffset: { x: 0, y: -14 },
              scaleByDistance: new NearFarScalar(1e5, 1.0, 8e6, 0.3),
              showBackground: true,
              backgroundColor: Color.fromCssColorString('#111A2E').withAlpha(0.85),
              backgroundPadding: { x: 5, y: 3 },
            }}
          />
        ))}

        {/* ── Risk zones as ellipses ── */}
        {zoneEntities.map(z => (
          <Entity
            key={z.key}
            position={z.position}
            ellipse={{
              semiMajorAxis: z.semiAxis,
              semiMinorAxis: z.semiAxis,
              material: z.fill,
              outline: true,
              outlineColor: z.outline,
              outlineWidth: 1,
              heightReference: HeightReference.CLAMP_TO_GROUND,
            }}
            description={'<div style="color:#e2e8f0;font-family:sans-serif"><b>' + z.name + '</b></div>'}
          />
        ))}

        {/* ── Animated vessel following the curved arc ── */}
        {showVessel && vesselPositions.length > 2 && (
          <AnimatedVessel positions={vesselPositions} />
        )}
      </Viewer>
    </div>
  )
}
