import { useEffect, useRef, useState, useMemo, useCallback, lazy, Suspense } from 'react'
import { MapContainer, TileLayer, Polyline, Circle, Popup, Marker, useMap } from 'react-leaflet'
import L from 'leaflet'
import RiskHeatmapLayer from './RiskHeatmapLayer'
import MapToggle from './MapToggle'
import GlobeLoader from './GlobeLoader'
import './MapView.css'

const EarthGlobe = lazy(() => import('./EarthGlobe'))

/* ── Heatmap Layer Component ── */
function HeatmapLayer({ points, options = {} }) {
  const map = useMap()
  const layerRef = useRef(null)

  useEffect(() => {
    if (!points || points.length === 0) {
      if (layerRef.current) {
        map.removeLayer(layerRef.current)
        layerRef.current = null
      }
      return
    }

    import('leaflet.heat').then(() => {
      if (layerRef.current) {
        map.removeLayer(layerRef.current)
      }
      layerRef.current = L.heatLayer(points, {
        radius: 35,
        blur: 25,
        maxZoom: 8,
        max: 1.0,
        gradient: {
          0.1: '#0044ff',
          0.3: '#00C2FF',
          0.5: '#22c55e',
          0.7: '#eab308',
          0.85: '#f97316',
          1.0: '#ef4444',
        },
        ...options,
      }).addTo(map)
    })

    return () => {
      if (layerRef.current) {
        map.removeLayer(layerRef.current)
        layerRef.current = null
      }
    }
  }, [points, map, options])

  return null
}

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
  showHeatmap = true,
  heatmapPoints = [],
  showVessel = true,
  routeCoordinates = [],
  highlightedRoute = null,
  onModeChange = null,
  onLocationClick = null,
  onRouteSelect = null,
}) {
  const [is3D, setIs3D] = useState(true)
  const [loading3D, setLoading3D] = useState(true)
  const mountedRef = useRef(false)

  const handleToggle3D = useCallback(() => {
    setIs3D(prev => {
      const next = !prev
      if (next) setLoading3D(true)
      return next
    })
  }, [])

  /* Notify parent of mode changes after state has settled (skip initial mount) */
  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true
      return
    }
    if (onModeChange) onModeChange(is3D ? '3D' : '2D')
  }, [is3D]) // eslint-disable-line react-hooks/exhaustive-deps

  /* Build heatmap data from risk markers */
  const heatPoints = useMemo(() => {
    if (!riskMarkers || riskMarkers.length === 0) return []
    return riskMarkers
      .filter(m => m.total_risk > 15)
      .map(m => [m.lat, m.lon, m.total_risk / 100])
  }, [riskMarkers])

  /* Build full route path for vessel animation */
  const vesselPath = useMemo(() => {
    if (routeCoordinates && routeCoordinates.length > 2) return routeCoordinates
    if (riskSegments && riskSegments.length > 0) {
      return riskSegments.map(s => s.start)
    }
    return []
  }, [routeCoordinates, riskSegments])

  return (
    <div className={`map-wrapper ${className}`} style={{ height }}>
      <MapToggle is3D={is3D} onToggle={handleToggle3D} />
      <div className="map-scan-line" />

      {is3D ? (
        <>
          {loading3D && <GlobeLoader />}
          <Suspense fallback={<GlobeLoader />}>
            <EarthGlobe
              riskSegments={riskSegments}
              stormZones={stormZones}
              piracyZones={piracyZones}
              congestionZones={congestionZones}
              riskMarkers={riskMarkers}
              routeCoordinates={routeCoordinates}
              fitBounds={fitBounds}
              showVessel={showVessel}
              onReady={() => setLoading3D(false)}
              onLocationClick={onLocationClick}
              onRouteSelect={onRouteSelect}
            />
          </Suspense>
        </>
      ) : (
      <MapContainer
        center={center}
        zoom={zoom}
        style={{ height: '100%', width: '100%' }}
        zoomControl={true}
        scrollWheelZoom={true}
        minZoom={2}
        maxZoom={10}
        maxBounds={[[-85, -180], [85, 180]]}
        maxBoundsViscosity={1.0}
        className="satellite-map"
      >
        <TileLayer
          attribution='Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community'
          url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
          noWrap={true}
          bounds={[[-85, -180], [85, 180]]}
        />

        {fitBounds && <FitBounds bounds={fitBounds} />}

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
          const baseColor = route.color || '#00C2FF'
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

        {/* Heatmap overlay — external points or risk-marker derived */}
        {showHeatmap && heatmapPoints.length > 0 && (
          <RiskHeatmapLayer data={heatmapPoints} />
        )}
        {showHeatmap && heatmapPoints.length === 0 && heatPoints.length > 0 && (
          <HeatmapLayer points={heatPoints} />
        )}

        {/* Animated vessel */}
        {showVessel && vesselPath.length > 2 && (
          <VesselMarker coordinates={vesselPath} speed={100} />
        )}
      </MapContainer>
      )}
    </div>
  )
}
