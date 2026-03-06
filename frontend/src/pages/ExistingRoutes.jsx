import { useState, useEffect, useCallback } from 'react'
import axios from 'axios'
import MapView from '../components/MapView'
import RiskPanel from '../components/RiskPanel'
import './ExistingRoutes.css'

const API = import.meta.env.VITE_API_URL || 'http://localhost:8000'

const ROUTE_LIST = [
  { id: 'dubai-singapore',      origin: 'Dubai',     destination: 'Singapore',   label: 'Dubai → Singapore' },
  { id: 'rotterdam-singapore',  origin: 'Rotterdam', destination: 'Singapore',   label: 'Rotterdam → Singapore' },
  { id: 'shanghai-losangeles',  origin: 'Shanghai',  destination: 'Los Angeles', label: 'Shanghai → Los Angeles' },
  { id: 'tokyo-dubai',          origin: 'Tokyo',     destination: 'Dubai',       label: 'Tokyo → Dubai' },
  { id: 'mumbai-singapore',     origin: 'Mumbai',    destination: 'Singapore',   label: 'Mumbai → Singapore' },
]

export default function ExistingRoutes() {
  const [selectedId, setSelectedId] = useState(null)
  const [routeData, setRouteData] = useState(null)
  const [riskZones, setRiskZones] = useState(null)
  const [loading, setLoading] = useState(true)
  const [transitioning, setTransitioning] = useState(false)
  const [showZones, setShowZones] = useState({ storms: true, piracy: true, congestion: true })
  const [mapMode, setMapMode] = useState('3D')
  const [globeRouteRisk, setGlobeRouteRisk] = useState(null)

  const loadRoute = useCallback(async (routeId) => {
    const route = ROUTE_LIST.find(r => r.id === routeId)
    if (!route) return
    setTransitioning(true)
    setSelectedId(routeId)
    try {
      const [riskRes, zonesRes] = await Promise.all([
        axios.post(`${API}/calculate-risk`, {
          origin_port: route.origin,
          destination_port: route.destination,
        }),
        riskZones ? Promise.resolve({ data: riskZones }) : axios.get(`${API}/risk-zones`),
      ])
      setRouteData(riskRes.data)
      if (!riskZones) setRiskZones(zonesRes.data)
    } catch (err) {
      console.error('Failed to fetch route:', err)
    } finally {
      setLoading(false)
      setTimeout(() => setTransitioning(false), 100)
    }
  }, [riskZones])

  useEffect(() => {
    loadRoute(ROUTE_LIST[0].id)
  }, [])

  const handleRouteChange = (routeId) => {
    if (routeId === selectedId) return
    loadRoute(routeId)
  }

  const handleLocationClick = useCallback(() => {
    setSelectedId(null)
    setRouteData(null)
    setGlobeRouteRisk(null)
  }, [])

  const handleRouteSelect = useCallback((routeRisk) => {
    if (!routeRisk) {
      setSelectedId(null)
      setRouteData(null)
      setGlobeRouteRisk(null)
      return
    }
    setGlobeRouteRisk(routeRisk)
    if (ROUTE_LIST.some(r => r.id === routeRisk.routeId)) {
      loadRoute(routeRisk.routeId)
    }
  }, [loadRoute])

  const handleModeChange = useCallback((mode) => {
    setMapMode(mode)
    if (mode === '2D' && !routeData) {
      loadRoute(ROUTE_LIST[0].id)
    }
  }, [loadRoute, routeData])

  const selected = ROUTE_LIST.find(r => r.id === selectedId)

  if (loading) {
    return (
      <div className="page-loading">
        <div className="loading-radar">
          <div className="radar-ring" />
          <div className="radar-sweep" />
          <div className="radar-dot" />
        </div>
        <p>Analyzing maritime route...</p>
      </div>
    )
  }

  return (
    <div className="existing-routes-page">
      <div className="container">
        <div className="page-header">
          <span className="section-tag">Maritime Intelligence</span>
          <h1>Global Shipping Routes</h1>
          <p>Select a route to visualize AI-analyzed risk assessments across major shipping lanes.</p>
        </div>

        {/* Route tabs — only in 2D mode */}
        {mapMode === '2D' && (
          <div className="route-tabs">
            {ROUTE_LIST.map((route) => (
              <button
                key={route.id}
                className={`route-tab ${route.id === selectedId ? 'active' : ''}`}
                onClick={() => handleRouteChange(route.id)}
              >
                <span className="tab-name">{route.label}</span>
                {route.id === selectedId && routeData?.risk && (
                  <span className="tab-score" style={{ color: routeData.risk.risk_color }}>
                    {routeData.risk.voyage_risk_score}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}

        {routeData && (
          <div className={`route-detail ${transitioning ? 'transitioning' : 'visible'}`}>
            {/* Route Statistics Bar */}
            <div className="route-stats-bar">
              <div className="stats-route-name">
                <span className="port-tag origin">{routeData.route.origin}</span>
                <span className="route-connector">
                  <svg width="40" height="12" viewBox="0 0 40 12">
                    <line x1="0" y1="6" x2="30" y2="6" stroke="#00C2FF" strokeWidth="2" strokeDasharray="4 2"/>
                    <polygon points="28,2 36,6 28,10" fill="#00C2FF"/>
                  </svg>
                </span>
                <span className="port-tag dest">{routeData.route.destination}</span>
              </div>
              <div className="stats-grid">
                <div className="stat-block">
                  <span className="stat-icon">📏</span>
                  <div>
                    <span className="stat-number">{routeData.route.total_distance_nm?.toLocaleString()}</span>
                    <span className="stat-unit">nautical miles</span>
                  </div>
                </div>
                <div className="stat-block">
                  <span className="stat-icon">⏱️</span>
                  <div>
                    <span className="stat-number">{routeData.route.estimated_duration_days}</span>
                    <span className="stat-unit">days estimated</span>
                  </div>
                </div>
                <div className="stat-block">
                  <span className="stat-icon">📍</span>
                  <div>
                    <span className="stat-number">{routeData.route.num_waypoints}</span>
                    <span className="stat-unit">waypoints</span>
                  </div>
                </div>
                <div className="stat-block risk-stat">
                  <span className="stat-icon">⚠️</span>
                  <div>
                    <span className="stat-number" style={{ color: routeData.risk?.risk_color }}>
                      {routeData.risk?.voyage_risk_score}
                    </span>
                    <span className="stat-unit">risk score</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Zone Toggles */}
            <div className="zone-toggles">
              <span className="toggle-heading">Layers</span>
              <label className="toggle-label">
                <input
                  type="checkbox"
                  checked={showZones.storms}
                  onChange={() => setShowZones(z => ({ ...z, storms: !z.storms }))}
                />
                <span className="toggle-dot storm" />
                Storm Zones
              </label>
              <label className="toggle-label">
                <input
                  type="checkbox"
                  checked={showZones.piracy}
                  onChange={() => setShowZones(z => ({ ...z, piracy: !z.piracy }))}
                />
                <span className="toggle-dot piracy" />
                Piracy Zones
              </label>
              <label className="toggle-label">
                <input
                  type="checkbox"
                  checked={showZones.congestion}
                  onChange={() => setShowZones(z => ({ ...z, congestion: !z.congestion }))}
                />
                <span className="toggle-dot congestion" />
                Congestion Zones
              </label>
            </div>
          </div>
        )}

        {/* Map — always rendered so 3D globe stays mounted even when no route is selected */}
        <div className="route-content-grid">
          <div className="map-column">
            <MapView
              height="600px"
              riskSegments={routeData?.risk?.risk_segments || []}
              stormZones={showZones.storms && riskZones ? riskZones.storm_zones : []}
              piracyZones={showZones.piracy && riskZones ? riskZones.piracy_zones : []}
              congestionZones={showZones.congestion && riskZones ? riskZones.congestion_zones : []}
              riskMarkers={routeData?.risk?.point_risks || []}
              routeCoordinates={routeData?.route?.coordinates || []}
              fitBounds={routeData ? [routeData.route.origin_coords, routeData.route.destination_coords] : null}
              showHeatmap={true}
              showVessel={!!routeData}
              onModeChange={handleModeChange}
              onLocationClick={handleLocationClick}
              onRouteSelect={handleRouteSelect}
            />
            {/* Map Legend */}
            <div className="map-legend">
              <div className="legend-title">Risk Level</div>
              <div className="legend-items">
                <span className="legend-item"><span className="dot" style={{ background: '#22c55e', boxShadow: '0 0 6px #22c55e' }} /> Low</span>
                <span className="legend-item"><span className="dot" style={{ background: '#84cc16', boxShadow: '0 0 6px #84cc16' }} /> Low-Med</span>
                <span className="legend-item"><span className="dot" style={{ background: '#eab308', boxShadow: '0 0 6px #eab308' }} /> Medium</span>
                <span className="legend-item"><span className="dot" style={{ background: '#f97316', boxShadow: '0 0 6px #f97316' }} /> High</span>
                <span className="legend-item"><span className="dot" style={{ background: '#ef4444', boxShadow: '0 0 6px #ef4444' }} /> Critical</span>
              </div>
            </div>
          </div>

          {/* Risk panel — show when route data or globe route risk is available */}
          {(routeData || globeRouteRisk) && (
            <div className="risk-column">
              <RiskPanel
                riskData={routeData?.risk}
                explanation={routeData?.explanation}
                anomalies={routeData?.anomalies}
                routeRisk={mapMode === '3D' ? globeRouteRisk : null}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
