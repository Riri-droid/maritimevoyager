/**
 * EarthGlobe.jsx — Three.js-based 3D Earth globe for maritime risk visualization.
 *
 * Uses react-globe.gl (built on Three.js / three-globe) to render:
 *   - NASA Blue Marble Earth with bump mapping
 *   - Waypoint-based ocean shipping routes that avoid land
 *   - Port markers as glowing points
 *   - Risk zones as animated rings
 *   - Animated vessel traveling along the selected route
 *   - Slow auto-rotation when idle
 *   - Route click → camera zoom to midpoint
 *   - Route hover → brightness boost + cursor change
 *
 * Adapted from the demo at https://github.com/Coder4261/demo.git
 */

import { useEffect, useRef, useState, useMemo, useCallback } from 'react'
import Globe from 'react-globe.gl'
import { shippingRoutes } from '../data/shippingRoutes'

/* ═══════════════════════════════════════════════════════
   Constants
   ═══════════════════════════════════════════════════════ */

/* Earth radius used by react-globe.gl internally (in GL units).
   Routes are placed at ROUTE_ALTITUDE = radius × 1.02 so they
   float slightly above the surface and never clip the globe. */
const EARTH_RADIUS = 100
const ROUTE_ALTITUDE = EARTH_RADIUS * 1.02

/* ═══════════════════════════════════════════════════════
   Port coordinates — { name, lat, lon }
   ═══════════════════════════════════════════════════════ */
const PORTS = [
  { name: 'Dubai',         lat: 25.276,  lon:  55.296 },
  { name: 'Singapore',     lat:  1.264,  lon: 103.822 },
  { name: 'Rotterdam',     lat: 51.923,  lon:   4.479 },
  { name: 'Shanghai',      lat: 31.230,  lon: 121.474 },
  { name: 'Los Angeles',   lat: 33.741,  lon:-118.265 },
  { name: 'Tokyo',         lat: 35.653,  lon: 139.839 },
  { name: 'Mumbai',        lat: 18.939,  lon:  72.835 },
  { name: 'Cape Town',     lat:-33.907,  lon:  18.417 },
  { name: 'New York',      lat: 40.689,  lon: -74.045 },
  { name: 'Hamburg',       lat: 53.546,  lon:   9.966 },
  { name: 'Busan',         lat: 35.095,  lon: 129.010 },
  { name: 'Jeddah',        lat: 21.517,  lon:  39.165 },
]

/* ═══════════════════════════════════════════════════════
   Risk zones — rendered as animated rings on the globe
   Storm → orange  |  Piracy → red  |  Congestion → purple
   ═══════════════════════════════════════════════════════ */
const RISK_ZONES = [
  { lat: 15.0, lon: 62.0,  maxR: 5, color: 'rgba(249,115,22,0.6)', name: 'Arabian Sea Cyclone Belt',    type: 'storm' },
  { lat: 20.0, lon: 135.0, maxR: 6, color: 'rgba(249,115,22,0.6)', name: 'Western Pacific Typhoon Belt', type: 'storm' },
  { lat: 25.0, lon: -55.0, maxR: 5, color: 'rgba(249,115,22,0.6)', name: 'North Atlantic Hurricane Zone',type: 'storm' },
  { lat: 15.0, lon: 88.0,  maxR: 4, color: 'rgba(249,115,22,0.6)', name: 'Bay of Bengal Cyclone Zone',   type: 'storm' },
  { lat: 12.0, lon: 48.0,  maxR: 5, color: 'rgba(255,40,40,0.85)',  name: 'Gulf of Aden',            type: 'piracy' },
  { lat:  4.0, lon:  3.0,  maxR: 5, color: 'rgba(255,40,40,0.85)',  name: 'Gulf of Guinea',          type: 'piracy' },
  { lat: 14.0, lon: 42.5,  maxR: 4, color: 'rgba(255,40,40,0.85)',  name: 'Red Sea / Bab el-Mandeb', type: 'piracy' },
  { lat:  1.5, lon: 106.0, maxR: 4, color: 'rgba(255,40,40,0.85)',  name: 'Malacca Strait',          type: 'piracy' },
  { lat:  1.3, lon: 103.8, maxR: 3.5, color: 'rgba(180,60,255,0.85)', name: 'Singapore Strait',   type: 'congestion' },
  { lat: 30.5, lon: 32.3,  maxR: 3.5, color: 'rgba(180,60,255,0.85)', name: 'Suez Canal',         type: 'congestion' },
  { lat: 26.5, lon: 56.0,  maxR: 3.5, color: 'rgba(180,60,255,0.85)', name: 'Strait of Hormuz',   type: 'congestion' },
  { lat: 31.2, lon: 121.5, maxR: 3.5, color: 'rgba(180,60,255,0.85)', name: 'Shanghai Port Area',  type: 'congestion' },
]

/* ═══════════════════════════════════════════════════════
   latLonToVector3 — Convert geographic coordinates to 3D
   ═══════════════════════════════════════════════════════

   Standard spherical-to-Cartesian conversion used by Three.js:
     φ (phi)   = co-latitude = (90 − lat) in radians
     θ (theta) = (lon + 180) in radians

     x = −radius × sin(φ) × cos(θ)
     y =  radius × cos(φ)
     z =  radius × sin(φ) × sin(θ)

   This matches the Three.js globe coordinate system where
   Y is up and the prime meridian faces +Z.
*/
function latLonToVector3(lat, lon, radius) {
  const phi   = (90 - lat)  * (Math.PI / 180)
  const theta = (lon + 180) * (Math.PI / 180)
  return {
    x: -radius * Math.sin(phi) * Math.cos(theta),
    y:  radius * Math.cos(phi),
    z:  radius * Math.sin(phi) * Math.sin(theta),
  }
}

/* ═══════════════════════════════════════════════════════
   buildRouteCurve — Interpolate waypoints into a smooth
   curve that floats above the Earth surface.
   ═══════════════════════════════════════════════════════

   Steps:
     1. Convert each [lat, lon] waypoint to a 3D Vector3 at
        ROUTE_ALTITUDE (1.02× Earth radius) so the path
        floats above the surface and avoids clipping.
     2. Use Catmull-Rom–style cubic interpolation between
        successive waypoints to produce a smooth curve.
     3. Sample up to 100 points total along the entire curve.
     4. Convert each 3D sample back to { lat, lng } for
        react-globe.gl's pathsData API.

   The cubic Hermite interpolation between pairs of points
   is applied on the 3D positions and the result is normalised
   back onto the sphere at ROUTE_ALTITUDE, so the curve hugs
   the Earth while remaining smooth.
*/
function buildRouteCurve(waypoints) {
  const maxSamples = 100
  const radius = ROUTE_ALTITUDE

  // Convert waypoints to 3D vectors at elevated radius
  const vectors = waypoints.map(([lat, lon]) => latLonToVector3(lat, lon, radius))

  // Determine samples per leg so total ≤ maxSamples
  const legs = vectors.length - 1
  const samplesPerLeg = Math.max(2, Math.floor(maxSamples / legs))

  const curvePoints = []
  for (let i = 0; i < legs; i++) {
    const p0 = vectors[Math.max(0, i - 1)]
    const p1 = vectors[i]
    const p2 = vectors[i + 1]
    const p3 = vectors[Math.min(vectors.length - 1, i + 2)]

    for (let s = 0; s < samplesPerLeg; s++) {
      const t = s / samplesPerLeg

      // Catmull-Rom interpolation on each axis
      const x = catmullRom(t, p0.x, p1.x, p2.x, p3.x)
      const y = catmullRom(t, p0.y, p1.y, p2.y, p3.y)
      const z = catmullRom(t, p0.z, p1.z, p2.z, p3.z)

      // Normalise back onto the sphere at ROUTE_ALTITUDE
      const len = Math.sqrt(x * x + y * y + z * z)
      const nx = (x / len) * radius
      const ny = (y / len) * radius
      const nz = (z / len) * radius

      // Convert back to lat/lng
      const lat = 90 - Math.acos(ny / radius) * (180 / Math.PI)
      const lng = Math.atan2(nz, -nx) * (180 / Math.PI) - 180
      // Normalise longitude to [-180, 180]
      const normLng = ((lng + 540) % 360) - 180

      curvePoints.push([lat, normLng])
    }
  }
  // Add final waypoint
  const last = waypoints[waypoints.length - 1]
  curvePoints.push([last[0], last[1]])

  return curvePoints
}

/* Catmull-Rom cubic interpolation helper */
function catmullRom(t, p0, p1, p2, p3) {
  const t2 = t * t
  const t3 = t2 * t
  return 0.5 * (
    (2 * p1) +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  )
}

/* ═══════════════════════════════════════════════════════
   focusRoute — Smooth camera fly-to a route's midpoint
   ═══════════════════════════════════════════════════════

   Computes the midpoint of the route's interpolated coords
   and uses react-globe.gl's pointOfView to animate the
   camera towards it at altitude 1.5 (close zoom).
*/
function focusRoute(globeRef, coords) {
  if (!globeRef.current || !coords?.length) return
  const mid = coords[Math.floor(coords.length / 2)]
  globeRef.current.pointOfView(
    { lat: mid[0], lng: mid[1], altitude: 1.5 },
    1000
  )
}

/* ═══════════════════════════════════════════════════════
   haversine — Great-circle distance (km) between two points
   ═══════════════════════════════════════════════════════ */
function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371
  const dLat = (lat2 - lat1) * Math.PI / 180
  const dLon = (lon2 - lon1) * Math.PI / 180
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

/* ═══════════════════════════════════════════════════════
   calculateLocationRisk — Score a clicked location based on
   haversine proximity to known RISK_ZONES.
   Storm +30 max | Piracy +40 max | Congestion +20 max | Total capped at 100
   ═══════════════════════════════════════════════════════ */
function calculateLocationRisk(lat, lon) {
  const nearby = []
  let stormRisk = 0, piracyRisk = 0, congestionRisk = 0

  for (const zone of RISK_ZONES) {
    const dist = haversine(lat, lon, zone.lat, zone.lon)
    const influence = zone.maxR * 200
    if (dist < influence) {
      const factor = 1 - dist / influence
      const score = Math.round(factor * (zone.type === 'piracy' ? 40 : zone.type === 'storm' ? 30 : 20))
      nearby.push({ ...zone, distance: Math.round(dist), score })
      if (zone.type === 'storm') stormRisk += score
      else if (zone.type === 'piracy') piracyRisk += score
      else congestionRisk += score
    }
  }

  return {
    lat, lon,
    stormRisk: Math.min(30, stormRisk),
    piracyRisk: Math.min(40, piracyRisk),
    congestionRisk: Math.min(20, congestionRisk),
    totalRisk: Math.min(100, stormRisk + piracyRisk + congestionRisk),
    nearby,
  }
}

/* ═══════════════════════════════════════════════════════
   calculateRouteRisk — Single source of truth for route
   risk scoring. Samples every point along the interpolated
   route against RISK_ZONES using haversine distance.

   Returns: { routeName, routeId, totalRisk, stormScore,
              piracyScore, congestionScore, avgRisk,
              peakRisk, highRiskPoints, nearby }
   ═══════════════════════════════════════════════════════ */
function calculateRouteRisk(routePath) {
  const nearbyZones = new Map()
  const pointRisks = []
  let highRiskPoints = 0

  // Sample every point (use step for very long routes)
  const step = Math.max(1, Math.floor(routePath.coords.length / 50))
  for (let i = 0; i < routePath.coords.length; i += step) {
    const [lat, lon] = routePath.coords[i]
    let pointTotal = 0
    for (const zone of RISK_ZONES) {
      const dist = haversine(lat, lon, zone.lat, zone.lon)
      const influence = zone.maxR * 200
      if (dist < influence) {
        const factor = 1 - dist / influence
        const score = Math.round(factor * (zone.type === 'piracy' ? 40 : zone.type === 'storm' ? 30 : 20))
        pointTotal += score
        const existing = nearbyZones.get(zone.name)
        if (!existing || score > existing.score) {
          nearbyZones.set(zone.name, { ...zone, distance: Math.round(dist), score })
        }
      }
    }
    const capped = Math.min(100, pointTotal)
    pointRisks.push(capped)
    if (capped > 50) highRiskPoints++
  }

  let stormScore = 0, piracyScore = 0, congestionScore = 0
  for (const z of nearbyZones.values()) {
    if (z.type === 'storm') stormScore += z.score
    else if (z.type === 'piracy') piracyScore += z.score
    else congestionScore += z.score
  }
  stormScore = Math.min(30, stormScore)
  piracyScore = Math.min(40, piracyScore)
  congestionScore = Math.min(20, congestionScore)
  const totalRisk = Math.min(100, stormScore + piracyScore + congestionScore)

  const avgRisk = pointRisks.length
    ? Math.round(pointRisks.reduce((a, b) => a + b, 0) / pointRisks.length)
    : 0
  const peakRisk = pointRisks.length ? Math.max(...pointRisks) : 0

  return {
    routeName: routePath.name,
    routeId: routePath.routeId,
    totalRisk,
    stormScore,
    piracyScore,
    congestionScore,
    avgRisk,
    peakRisk,
    highRiskPoints,
    totalPoints: pointRisks.length,
    nearby: [...nearbyZones.values()].sort((a, b) => b.score - a.score),
  }
}

/* ═══════════════════════════════════════════════════════
   EarthGlobe — Main component
   ═══════════════════════════════════════════════════════ */
export default function EarthGlobe({
  riskSegments = [],
  stormZones = [],
  piracyZones = [],
  congestionZones = [],
  riskMarkers = [],
  routeCoordinates = [],
  fitBounds = null,
  showVessel = true,
  onReady = null,
  onLocationClick = null,
  onRouteSelect = null,
}) {
  const globeRef = useRef()
  const containerRef = useRef()
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 })
  const [selectedRoute, setSelectedRoute] = useState(null)
  const [hoveredRoute, setHoveredRoute] = useState(null)
  const vesselTimerRef = useRef(null)
  const [vesselIdx, setVesselIdx] = useState(0)
  const [clickedLocation, setClickedLocation] = useState(null)
  const [locationRisk, setLocationRisk] = useState(null)
  const [routeRisk, setRouteRisk] = useState(null)

  /* ── Resize observer ── */
  useEffect(() => {
    const update = () => {
      if (containerRef.current) {
        setDimensions({
          width: containerRef.current.offsetWidth,
          height: containerRef.current.offsetHeight,
        })
      }
    }
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])

  /* ── Store onReady in a ref so the Globe callback always
       sees the latest version without re-triggering effects. ── */
  const onReadyRef = useRef(onReady)
  useEffect(() => { onReadyRef.current = onReady }, [onReady])

  /* ── Called by react-globe.gl once textures are loaded and
       the globe is fully rendered and interactive. ── */
  const handleGlobeReady = useCallback(() => {
    const globe = globeRef.current
    if (!globe) return
    const controls = globe.controls()
    if (controls) {
      controls.autoRotate = true
      controls.autoRotateSpeed = 0.4
    }
    globe.pointOfView({ lat: 20, lng: 60, altitude: 2.2 }, 0)
    if (onReadyRef.current) onReadyRef.current()
  }, [])

  /* ── Build smooth ocean-route paths from waypoints ──
       Each route's waypoints are interpolated via buildRouteCurve
       (Catmull-Rom cubic spline) into ≤ 100 points that follow
       ocean corridors and float above the Earth surface.            */
  const routePaths = useMemo(() => {
    return shippingRoutes.map((route, i) => {
      const coords = buildRouteCurve(route.waypoints)
      return {
        id: i,
        routeId: route.id,
        name: route.name,
        color: route.color,
        coords,
      }
    })
  }, [])

  /* ── Port label elements ── */
  const portHtmlData = useMemo(() => PORTS, [])

  /* ── Risk zone rings ── */
  const ringsData = useMemo(() => {
    const rings = [...RISK_ZONES]
    const addDynamic = (list, type, color) => {
      if (!list?.length) return
      list.forEach(z => {
        rings.push({
          lat: z.center[0], lon: z.center[1],
          maxR: Math.min(z.radius / 100000, 5),
          color, name: z.name, type,
        })
      })
    }
    addDynamic(stormZones, 'storm', 'rgba(249,115,22,0.6)')
    addDynamic(piracyZones, 'piracy', 'rgba(239,68,68,0.7)')
    addDynamic(congestionZones, 'congestion', 'rgba(168,85,247,0.6)')
    return rings
  }, [stormZones, piracyZones, congestionZones])

  /* ── Vessel animation along the active route ──
       Only animate when a route is explicitly selected. */
  const activeCoords = selectedRoute !== null
    ? (routePaths[selectedRoute]?.coords || [])
    : []

  useEffect(() => {
    if (!showVessel || activeCoords.length < 2) return
    setVesselIdx(0)
    vesselTimerRef.current = setInterval(() => {
      setVesselIdx(prev => (prev + 1) % activeCoords.length)
    }, 120)
    return () => clearInterval(vesselTimerRef.current)
  }, [activeCoords, showVessel])

  const vesselData = useMemo(() => {
    if (!showVessel || activeCoords.length < 2) return []
    const pos = activeCoords[vesselIdx]
    if (!pos) return []
    return [{ lat: pos[0], lng: pos[1], name: 'Vessel' }]
  }, [vesselIdx, activeCoords, showVessel])

  /* ── Click marker for location risk ── */
  const clickMarkerData = useMemo(() => {
    if (!clickedLocation) return []
    return [{ lat: clickedLocation.lat, lng: clickedLocation.lng, name: 'ClickedLocation' }]
  }, [clickedLocation])

  /* ── Route click — highlight + zoom + calculate risk ── */
  const handleRouteClick = useCallback((idx) => {
    setClickedLocation(null)
    setLocationRisk(null)
    setSelectedRoute(prev => {
      const newVal = prev === idx ? null : idx
      if (newVal !== null) {
        const path = routePaths[newVal]
        focusRoute(globeRef, path?.coords)
        const risk = calculateRouteRisk(path)
        setRouteRisk(risk)
        const controls = globeRef.current?.controls()
        if (controls) controls.autoRotate = false
        if (onRouteSelect) onRouteSelect(risk)
      } else {
        setRouteRisk(null)
        if (globeRef.current) {
          const controls = globeRef.current.controls()
          if (controls) controls.autoRotate = true
          globeRef.current.pointOfView({ lat: 20, lng: 60, altitude: 2.2 }, 1000)
        }
        if (onRouteSelect) onRouteSelect(null)
      }
      return newVal
    })
  }, [routePaths, onRouteSelect])

  /* ── Route hover — highlight route + cursor change ── */
  const handleRouteHover = useCallback((idx) => {
    setHoveredRoute(idx)
    if (containerRef.current) {
      containerRef.current.style.cursor = idx !== null ? 'pointer' : 'default'
    }
  }, [])

  /* ── Globe background click — location risk detection ── */
  const handleGlobeClick = useCallback(({ lat, lng }) => {
    const risk = calculateLocationRisk(lat, lng)
    setClickedLocation({ lat, lng })
    setLocationRisk(risk)
    setSelectedRoute(null)
    setRouteRisk(null)
    const controls = globeRef.current?.controls()
    if (controls) controls.autoRotate = false
    if (onLocationClick) onLocationClick(risk)
    if (onRouteSelect) onRouteSelect(null)
  }, [onLocationClick, onRouteSelect])

  return (
    <div
      ref={containerRef}
      style={{ width: '100%', height: '100%', position: 'relative', background: '#0B1220' }}
    >
      {/* Route risk panel — shown when a route is clicked on the globe */}
      {routeRisk && selectedRoute !== null && (
        <div style={{
          position: 'absolute', top: 12, left: 12, zIndex: 10,
          background: 'rgba(17,26,46,0.92)', border: '1px solid rgba(0,194,255,0.25)',
          borderRadius: 10, padding: '14px 18px', fontFamily: 'Inter, sans-serif',
          color: '#e2e8f0', maxWidth: 280, backdropFilter: 'blur(8px)',
        }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#00C2FF', marginBottom: 4 }}>
            🚢 Route Risk Analysis
          </div>
          <div style={{ fontSize: 12, color: '#cbd5e1', marginBottom: 8 }}>
            {routeRisk.routeName}
          </div>
          <div style={{
            fontSize: 32, fontWeight: 700, marginBottom: 6,
            color: routeRisk.totalRisk > 60 ? '#ef4444' : routeRisk.totalRisk > 30 ? '#f97316' : '#22c55e',
          }}>
            {routeRisk.totalRisk}
            <span style={{ fontSize: 12, fontWeight: 400, color: '#94a3b8', marginLeft: 4 }}>/100 risk</span>
          </div>
          <div style={{ display: 'flex', gap: 12, marginBottom: 10, fontSize: 11 }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{ color: '#f97316', fontWeight: 600, fontSize: 18 }}>{routeRisk.stormScore}</div>
              <div style={{ color: '#94a3b8', fontSize: 9 }}>Storm</div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <div style={{ color: '#ef4444', fontWeight: 600, fontSize: 18 }}>{routeRisk.piracyScore}</div>
              <div style={{ color: '#94a3b8', fontSize: 9 }}>Piracy</div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <div style={{ color: '#a855f7', fontWeight: 600, fontSize: 18 }}>{routeRisk.congestionScore}</div>
              <div style={{ color: '#94a3b8', fontSize: 9 }}>Congestion</div>
            </div>
          </div>
          {routeRisk.nearby.length > 0 && (
            <div style={{ borderTop: '1px solid rgba(0,194,255,0.15)', paddingTop: 8 }}>
              <div style={{ fontSize: 10, color: '#64748b', marginBottom: 4 }}>Risk Zones Along Route</div>
              {routeRisk.nearby.map((z, i) => (
                <div key={i} style={{
                  fontSize: 10, color: '#cbd5e1', marginBottom: 3,
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span style={{
                      width: 6, height: 6, borderRadius: '50%', display: 'inline-block',
                      background: z.type === 'storm' ? '#f97316' : z.type === 'piracy' ? '#ef4444' : '#a855f7',
                    }} />
                    {z.name}
                  </span>
                  <span style={{ color: '#94a3b8' }}>{z.distance} km</span>
                </div>
              ))}
            </div>
          )}
          <button
            onClick={() => handleRouteClick(selectedRoute)}
            style={{
              marginTop: 8, width: '100%', padding: '5px 0', fontSize: 10,
              background: 'rgba(0,194,255,0.1)', border: '1px solid rgba(0,194,255,0.3)',
              borderRadius: 5, color: '#00C2FF', cursor: 'pointer', fontFamily: 'Inter, sans-serif',
            }}
          >
            Deselect Route
          </button>
        </div>
      )}

      {/* Location risk panel — shown when globe is clicked */}
      {locationRisk && selectedRoute === null && (
        <div style={{
          position: 'absolute', top: 12, left: 12, zIndex: 10,
          background: 'rgba(17,26,46,0.92)', border: '1px solid rgba(0,194,255,0.25)',
          borderRadius: 10, padding: '14px 18px', fontFamily: 'Inter, sans-serif',
          color: '#e2e8f0', maxWidth: 260, backdropFilter: 'blur(8px)',
        }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#00C2FF', marginBottom: 8 }}>
            📍 Location Risk Analysis
          </div>
          <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 8 }}>
            {locationRisk.lat.toFixed(2)}°, {locationRisk.lon.toFixed(2)}°
          </div>
          <div style={{
            fontSize: 28, fontWeight: 700, marginBottom: 6,
            color: locationRisk.totalRisk > 60 ? '#ef4444' : locationRisk.totalRisk > 30 ? '#f97316' : '#22c55e',
          }}>
            {locationRisk.totalRisk}
            <span style={{ fontSize: 12, fontWeight: 400, color: '#94a3b8', marginLeft: 4 }}>/100</span>
          </div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 8, fontSize: 10 }}>
            <span style={{ color: '#f97316' }}>🌊 {locationRisk.stormRisk}</span>
            <span style={{ color: '#ef4444' }}>☠️ {locationRisk.piracyRisk}</span>
            <span style={{ color: '#a855f7' }}>🚢 {locationRisk.congestionRisk}</span>
          </div>
          {locationRisk.nearby.length > 0 && (
            <div style={{ borderTop: '1px solid rgba(0,194,255,0.15)', paddingTop: 8 }}>
              <div style={{ fontSize: 10, color: '#64748b', marginBottom: 4 }}>Nearby Risk Drivers</div>
              {locationRisk.nearby.map((z, i) => (
                <div key={i} style={{
                  fontSize: 10, color: '#cbd5e1', marginBottom: 3,
                  display: 'flex', justifyContent: 'space-between',
                }}>
                  <span>{z.name}</span>
                  <span style={{ color: '#94a3b8' }}>{z.distance} km</span>
                </div>
              ))}
            </div>
          )}
          <button
            onClick={() => {
              setClickedLocation(null)
              setLocationRisk(null)
              const c = globeRef.current?.controls()
              if (c) c.autoRotate = true
            }}
            style={{
              marginTop: 8, width: '100%', padding: '5px 0', fontSize: 10,
              background: 'rgba(0,194,255,0.1)', border: '1px solid rgba(0,194,255,0.3)',
              borderRadius: 5, color: '#00C2FF', cursor: 'pointer', fontFamily: 'Inter, sans-serif',
            }}
          >
            Clear Selection
          </button>
        </div>
      )}

      {/* Legend panel */}
      <div style={{
        position: 'absolute', bottom: 12, right: 12, zIndex: 10,
        background: 'rgba(17,26,46,0.85)', border: '1px solid rgba(0,194,255,0.15)',
        borderRadius: 8, padding: '10px 14px', fontSize: 11,
        color: '#94a3b8', fontFamily: 'Inter, sans-serif',
        pointerEvents: 'none',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#f97316', display: 'inline-block' }} />
          Storm Zone
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#ef4444', display: 'inline-block' }} />
          Piracy Zone
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#a855f7', display: 'inline-block' }} />
          Congestion Zone
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#00C2FF', display: 'inline-block' }} />
          Port / Vessel
        </div>
      </div>

      {/* Three.js Globe
           - Earth textures: NASA Blue Marble + bump map for topology
           - Atmosphere: cyan glow matching the ocean theme
           - Shipping routes: waypoint-based ocean paths interpolated via
             Catmull-Rom spline, floating at 1.02× Earth radius
           - Risk zones: animated outward-pulsing rings
           - Ports + vessel: HTML-element markers on the globe surface
           - Route click → camera zoom, route hover → highlight           */}
      {dimensions.width > 0 && (
        <Globe
          ref={globeRef}
          width={dimensions.width}
          height={dimensions.height}
          globeImageUrl="//unpkg.com/three-globe/example/img/earth-blue-marble.jpg"
          bumpImageUrl="//unpkg.com/three-globe/example/img/earth-topology.png"
          backgroundImageUrl="//unpkg.com/three-globe/example/img/night-sky.png"
          atmosphereColor="#00C2FF"
          atmosphereAltitude={0.18}
          onGlobeReady={handleGlobeReady}
          pathsData={routePaths}
          pathPoints="coords"
          pathPointLat={p => p[0]}
          pathPointLng={p => p[1]}
          pathColor={path => {
            // Selected route keeps full color; hovered route brightens;
            // unselected/unhovered routes fade out when something is active
            if (selectedRoute !== null) {
              return path.id === selectedRoute ? path.color : 'rgba(100,116,139,0.12)'
            }
            if (hoveredRoute !== null) {
              return path.id === hoveredRoute ? path.color : 'rgba(100,116,139,0.25)'
            }
            return path.color
          }}
          pathDashLength={0.008}
          pathDashGap={0.004}
          pathDashAnimateTime={60000}
          pathStroke={path => {
            if (selectedRoute !== null && path.id === selectedRoute) return 4
            if (hoveredRoute !== null && path.id === hoveredRoute) return 3
            return 2
          }}
          onPathClick={path => handleRouteClick(path.id)}
          onPathHover={path => handleRouteHover(path ? path.id : null)}
          pathTransitionDuration={300}
          ringsData={ringsData}
          ringLat={d => d.lat}
          ringLng={d => d.lon}
          ringColor={d => {
            if (d.type === 'piracy') return [d.color, 'rgba(255,40,40,0)']
            if (d.type === 'congestion') return [d.color, 'rgba(180,60,255,0)']
            return d.color
          }}
          ringMaxRadius={d => d.maxR}
          ringPropagationSpeed={d => d.type === 'piracy' ? 2 : d.type === 'congestion' ? 1.5 : 1}
          ringRepeatPeriod={d => d.type === 'piracy' ? 800 : d.type === 'congestion' ? 1000 : 1200}
          onGlobeClick={handleGlobeClick}
          htmlElementsData={[...portHtmlData, ...vesselData, ...clickMarkerData]}
          htmlLat={d => d.lat}
          htmlLng={d => d.lon ?? d.lng}
          htmlAltitude={0.01}
          htmlElement={d => {
            const el = document.createElement('div')
            el.style.pointerEvents = 'none'

            if (d.name === 'ClickedLocation') {
              el.innerHTML = `
                <style>@keyframes pulseClick{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(1.8);opacity:0.4}}</style>
                <div style="display:flex;flex-direction:column;align-items:center;">
                  <div style="width:18px;height:18px;border-radius:50%;background:rgba(0,194,255,0.3);
                    box-shadow:0 0 24px 10px rgba(0,194,255,0.5);border:2px solid #00C2FF;
                    animation:pulseClick 2s ease-in-out infinite;"></div>
                </div>
              `
              return el
            }

            if (d.name === 'Vessel') {
              el.innerHTML = `
                <div style="display:flex;flex-direction:column;align-items:center;">
                  <div style="width:12px;height:12px;border-radius:50%;background:#00C2FF;
                    box-shadow:0 0 12px 4px rgba(0,194,255,0.7);border:2px solid #fff;"></div>
                  <span style="color:#00C2FF;font-size:9px;font-family:Inter,sans-serif;
                    margin-top:2px;text-shadow:0 0 4px #000;">▲ Vessel</span>
                </div>
              `
            } else {
              el.innerHTML = `
                <div style="display:flex;flex-direction:column;align-items:center;">
                  <div style="width:8px;height:8px;border-radius:50%;background:#00C2FF;
                    box-shadow:0 0 8px 2px rgba(0,194,255,0.6);border:1px solid rgba(255,255,255,0.4);"></div>
                  <span style="color:rgba(255,255,255,0.85);font-size:10px;font-family:Inter,sans-serif;
                    margin-top:2px;text-shadow:0 0 4px #000;background:rgba(17,26,46,0.85);
                    padding:1px 5px;border-radius:3px;">${d.name}</span>
                </div>
              `
            }
            return el
          }}
        />
      )}
    </div>
  )
}
