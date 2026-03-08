import { useEffect, useRef, useState, useMemo, lazy, Suspense } from 'react'
import { MapContainer, TileLayer, Polyline, Circle, Popup, Marker, useMap } from 'react-leaflet'
import L from 'leaflet'
import RiskHeatmapLayer from './RiskHeatmapLayer'
import './MapView.css'

const Map3D = lazy(() => import('./Map3D'))

/* ── Animated Vessel Marker ── */
function VesselMarker({ coordinates, speed = 80 }) {
  const map = useMap()
  const markerRef = useRef(null)
  const animRef = useRef(null)
  const indexRef = useRef(0)

  const vesselIcon = useMemo(() => L.divIcon({
    className: 'vessel-icon',
    html: `<div class="vessel-marker">
      <div class="vessel-glow"></div>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="#00C2FF">
        <path d="M12 2L4 20h16L12 2zm0 4l5 12H7l5-12z" opacity="0.9"/>
        <path d="M12 2l3.5 8H8.5L12 2z" fill="#33CFFF"/>
      </svg>
    </div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  }), [])

  useEffect(() => {
    if (!coordinates || coordinates.length < 2) return

    if (markerRef.current) {
      map.removeLayer(markerRef.current)
    }

    const startPos = coordinates[0]
    markerRef.current = L.marker([startPos[0], startPos[1]], { icon: vesselIcon }).addTo(map)
    indexRef.current = 0

    const animate = () => {
      indexRef.current = (indexRef.current + 1) % coordinates.length
      const pos = coordinates[indexRef.current]
      if (markerRef.current && pos) {
        markerRef.current.setLatLng([pos[0], pos[1]])
      }
      animRef.current = setTimeout(animate, speed)
    }

    animRef.current = setTimeout(animate, speed)

    return () => {
      if (animRef.current) clearTimeout(animRef.current)
      if (markerRef.current) map.removeLayer(markerRef.current)
    }
  }, [coordinates, map, vesselIcon, speed])

  return null
}

/* ── Fit Bounds ── */
function FitBounds({ bounds }) {
  const map = useMap()
  useEffect(() => {
    if (bounds && bounds.length >= 2) {
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 6 })
    }
  }, [bounds, map])
  return null
}

export default function MapView({
  center = [20, 60],
  zoom = 3,
  routes = [],
  riskSegments = [],
  stormZones = [],
  piracyZones = [],
  congestionZones = [],
  riskMarkers = [],
  fitBounds = null,
  height = '500px',
  className = '',
  showHeatmap = false,
  heatmapPoints = [],
  showVessel = true,
  routeCoordinates = [],
  highlightedRoute = null,
}) {
  const [mapMode, setMapMode] = useState('2D')

  /* Build full route path for vessel animation */
  const vesselPath = useMemo(() => {
    if (routeCoordinates && routeCoordinates.length > 2) return routeCoordinates
    if (riskSegments && riskSegments.length > 0) {
      return riskSegments.map(s => s.start)
    }
    return []
  }, [routeCoordinates, riskSegments])

  const worldBounds = [[-85, -180], [85, 180]]

  return (
    <div className={`map-wrapper ${className}`} style={{ height }}>
      {/* 2D ↔ 3D Toggle */}
      <div className="map-mode-toggle">
        <button
          className={`mode-btn ${mapMode === '2D' ? 'active' : ''}`}
          onClick={() => setMapMode('2D')}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="12" y1="3" x2="12" y2="21"/></svg>
          2D
        </button>
        <button
          className={`mode-btn ${mapMode === '3D' ? 'active' : ''}`}
          onClick={() => setMapMode('3D')}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="10" ry="4"/><line x1="12" y1="2" x2="12" y2="22"/></svg>
          3D
        </button>
      </div>

      {mapMode === '3D' ? (
        <Suspense fallback={<div className="map-3d-loading"><div className="loading-spinner" /><span>Loading 3D Globe…</span></div>}>
          <Map3D
            routes={routes}
            riskSegments={riskSegments}
            stormZones={stormZones}
            piracyZones={piracyZones}
            congestionZones={congestionZones}
            riskMarkers={riskMarkers}
            routeCoordinates={routeCoordinates}
            fitBounds={fitBounds}
            height={height}
            highlightedRoute={highlightedRoute}
            showHeatmap={showHeatmap}
            heatmapPoints={heatmapPoints}
          />
        </Suspense>
      ) : (
        <>
      <div className="map-scan-line" />
      <MapContainer
        center={center}
        zoom={zoom}
        style={{ height: '100%', width: '100%' }}
        zoomControl={true}
        scrollWheelZoom={true}
        maxBounds={worldBounds}
        maxBoundsViscosity={1.0}
        minZoom={2}
        maxZoom={10}
        className="satellite-map"
      >
        <TileLayer
          attribution='Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community'
          url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
          noWrap={true}
        />

        {fitBounds && <FitBounds bounds={fitBounds} />}

        {/* Spatial risk heatmap — above basemap, below everything else */}
        {showHeatmap && heatmapPoints.length > 0 && (
          <RiskHeatmapLayer data={heatmapPoints} />
        )}

        {/* Outer glow layer for route */}
        {riskSegments.map((seg, i) => (
          <Polyline
            key={`glow-${i}`}
            positions={[seg.start, seg.end]}
            pathOptions={{
              color: seg.color,
              weight: 9,
              opacity: 0.15,
              lineCap: 'round',
              lineJoin: 'round',
            }}
          />
        ))}

        {/* Risk-colored route segments */}
        {riskSegments.map((seg, i) => (
          <Polyline
            key={`seg-${i}`}
            positions={[seg.start, seg.end]}
            pathOptions={{
              color: seg.color,
              weight: 5,
              opacity: 0.9,
              lineCap: 'round',
              lineJoin: 'round',
            }}
          >
            <Popup>
              <div className="map-popup">
                <strong>Risk: {seg.risk}%</strong>
              </div>
            </Popup>
          </Polyline>
        ))}

        {/* Simple route lines (when no risk segments) — glow layer first, main line on top */}
        {routes.map((route, i) => {
          const isHighlighted = !highlightedRoute || route.highlighted
          const baseColor = route.color || '#007AFF'
          const positions = route.coordinates.map(c => [c[0], c[1]])
          return [
            /* Glow layer */
            <Polyline
              key={`route-glow-${i}`}
              positions={positions}
              pathOptions={{
                color: baseColor,
                weight: isHighlighted ? 10 : 6,
                opacity: isHighlighted ? 0.25 : 0.1,
                lineCap: 'round',
                lineJoin: 'round',
              }}
            />,
            /* Main route line */
            <Polyline
              key={`route-${i}`}
              positions={positions}
              pathOptions={{
                color: baseColor,
                weight: isHighlighted ? 5 : 2,
                opacity: isHighlighted ? 0.95 : 0.35,
                lineCap: 'round',
                lineJoin: 'round',
                dashArray: route.dashed ? '8 8' : (!highlightedRoute || isHighlighted) ? null : '6 4',
              }}
            >
              {route.name && (
                <Popup>
                  <div className="map-popup">
                    <strong>{route.name}</strong>
                    {route.distance && <p>{route.distance}</p>}
                  </div>
                </Popup>
              )}
            </Polyline>,
          ]
        })}

        {/* Storm Zones - orange, dashed, semi-transparent glow */}
        {stormZones.map((zone, i) => (
          <Circle
            key={`storm-${i}`}
            center={zone.center}
            radius={zone.radius * 111000}
            pathOptions={{
              color: '#f97316',
              fillColor: '#f97316',
              fillOpacity: 0.2,
              weight: 1.5,
              dashArray: '8 6',
              className: 'storm-zone-circle',
            }}
          >
            <Popup>
              <div className="map-popup">
                <strong>⛈ {zone.name}</strong>
                <p>{zone.description}</p>
                <p>Severity: {(zone.severity * 100).toFixed(0)}%</p>
              </div>
            </Popup>
          </Circle>
        ))}

        {/* Piracy Zones - red with pulse animation */}
        {piracyZones.map((zone, i) => [
          <Circle
            key={`piracy-pulse-${i}`}
            center={zone.center}
            radius={zone.radius * 111000 * 0.7}
            pathOptions={{
              color: '#ef4444',
              fillColor: '#ef4444',
              fillOpacity: 0.08,
              weight: 0,
              className: 'piracy-zone-pulse',
            }}
          />,
          <Circle
            key={`piracy-${i}`}
            center={zone.center}
            radius={zone.radius * 111000}
            pathOptions={{
              color: '#ef4444',
              fillColor: '#ef4444',
              fillOpacity: 0.25,
              weight: 2,
              className: 'piracy-zone-circle',
            }}
          >
            <Popup>
              <div className="map-popup">
                <strong>☠ {zone.name}</strong>
                <p>{zone.description}</p>
                <p>Severity: {(zone.severity * 100).toFixed(0)}%</p>
              </div>
            </Popup>
          </Circle>,
        ])}

        {/* Congestion Zones - purple, semi-transparent */}
        {congestionZones.map((zone, i) => (
          <Circle
            key={`congestion-${i}`}
            center={zone.center}
            radius={zone.radius * 111000}
            pathOptions={{
              color: '#a855f7',
              fillColor: '#a855f7',
              fillOpacity: 0.2,
              weight: 1.5,
              dashArray: '4 4',
              className: 'congestion-zone-circle',
            }}
          >
            <Popup>
              <div className="map-popup">
                <strong>🚢 {zone.name}</strong>
                <p>{zone.description}</p>
                <p>Severity: {(zone.severity * 100).toFixed(0)}%</p>
              </div>
            </Popup>
          </Circle>
        ))}

        {/* Risk markers along route - glowing dots */}
        {riskMarkers
          .filter(m => m.total_risk > 40)
          .map((marker, i) => (
            <Circle
              key={`marker-${i}`}
              center={[marker.lat, marker.lon]}
              radius={25000}
              pathOptions={{
                color: marker.risk_level === 'high' ? '#ef4444' : '#eab308',
                fillColor: marker.risk_level === 'high' ? '#ef4444' : '#eab308',
                fillOpacity: 0.45,
                weight: 2,
                className: marker.risk_level === 'high' ? 'risk-marker-high' : 'risk-marker-med',
              }}
            >
              <Popup>
                <div className="map-popup">
                  <strong>Risk: {marker.total_risk}%</strong>
                  <p>Weather: {marker.weather_risk}%</p>
                  <p>Piracy: {marker.piracy_risk}%</p>
                  <p>Congestion: {marker.congestion_risk}%</p>
                </div>
              </Popup>
            </Circle>
          ))}

        {/* Animated vessel */}
        {showVessel && vesselPath.length > 2 && (
          <VesselMarker coordinates={vesselPath} speed={100} />
        )}
      </MapContainer>
        </>
      )}
    </div>
  )
}
