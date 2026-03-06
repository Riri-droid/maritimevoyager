import { useState, useEffect, useCallback } from 'react'
import axios from 'axios'
import MapView from '../components/MapView'
import RiskPanel from '../components/RiskPanel'
import './ExistingRoutes.css'

const API = import.meta.env.VITE_API_URL || 'http://localhost:8000'

const ROUTE_LIST = [
  { origin: 'Dubai', destination: 'Singapore', label: 'Dubai → Singapore' },
  { origin: 'Rotterdam', destination: 'Shanghai', label: 'Rotterdam → Shanghai' },
  { origin: 'Los Angeles', destination: 'Tokyo', label: 'Los Angeles → Tokyo' },
  { origin: 'Mumbai', destination: 'Cape Town', label: 'Mumbai → Cape Town' },
  { origin: 'New York', destination: 'Rotterdam', label: 'New York → Rotterdam' },
  { origin: 'Dubai', destination: 'Jeddah', label: 'Dubai → Jeddah' },
]

export default function ExistingRoutes() {
  const [selectedIdx, setSelectedIdx] = useState(0)
  const [routeData, setRouteData] = useState(null)
  const [riskZones, setRiskZones] = useState(null)
  const [loading, setLoading] = useState(true)
  const [transitioning, setTransitioning] = useState(false)
  const [showZones, setShowZones] = useState({ storms: true, piracy: true, congestion: true })

  const loadRoute = useCallback(async (idx) => {
    setTransitioning(true)
    try {
      const r = ROUTE_LIST[idx]
      const [riskRes, zonesRes] = await Promise.all([
        axios.post(`${API}/calculate-risk`, {
          origin_port: r.origin,
          destination_port: r.destination,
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
    loadRoute(0)
  }, [])

  const handleRouteChange = (idx) => {
    if (idx === selectedIdx) return
    setSelectedIdx(idx)
    loadRoute(idx)
  }

  const selected = ROUTE_LIST[selectedIdx]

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

        {/* Route Selector Dropdown */}
        <div className="route-selector-bar">
          <div className="selector-label">
            <span className="selector-icon">🌐</span>
            <span>Select Route</span>
          </div>
          <div className="route-dropdown-wrapper">
            <select
              className="route-dropdown"
              value={selectedIdx}
              onChange={(e) => handleRouteChange(Number(e.target.value))}
            >
              {ROUTE_LIST.map((r, i) => (
                <option key={i} value={i}>{r.label}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Quick route tabs */}
        <div className="route-tabs">
          {ROUTE_LIST.map((route, i) => (
            <button
              key={i}
              className={`route-tab ${i === selectedIdx ? 'active' : ''}`}
              onClick={() => handleRouteChange(i)}
            >
              <span className="tab-name">{route.label}</span>
              {i === selectedIdx && routeData?.risk && (
                <span className="tab-score" style={{ color: routeData.risk.risk_color }}>
                  {routeData.risk.voyage_risk_score}
                </span>
              )}
            </button>
          ))}
        </div>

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

            {/* Map & Risk Panel */}
            <div className="route-content-grid">
              <div className="map-column">
                <MapView
                  height="600px"
                  riskSegments={routeData.risk?.risk_segments || []}
                  stormZones={showZones.storms && riskZones ? riskZones.storm_zones : []}
                  piracyZones={showZones.piracy && riskZones ? riskZones.piracy_zones : []}
                  congestionZones={showZones.congestion && riskZones ? riskZones.congestion_zones : []}
                  riskMarkers={routeData.risk?.point_risks || []}
                  routeCoordinates={routeData.route?.coordinates || []}
                  fitBounds={[routeData.route.origin_coords, routeData.route.destination_coords]}
                  showHeatmap={true}
                  showVessel={true}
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

              <div className="risk-column">
                <RiskPanel
                  riskData={routeData.risk}
                  explanation={routeData.explanation}
                  anomalies={routeData.anomalies}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
