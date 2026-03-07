import { useState, useEffect } from 'react'
import axios from 'axios'
import MapView from '../components/MapView'
import RiskPanel from '../components/RiskPanel'
import RouteSelector from '../components/RouteSelector'
import './CreateRoute.css'

const API = import.meta.env.VITE_API_URL || 'http://localhost:8000'

const ROUTE_COLORS = { fastest: '#3b82f6', safest: '#22c55e', balanced: '#eab308' }
const ROUTE_LABELS = { fastest: 'Fastest', safest: 'Safest', balanced: 'Balanced' }

export default function CreateRoute() {
  const [origin, setOrigin] = useState('')
  const [destination, setDestination] = useState('')
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [riskZones, setRiskZones] = useState(null)
  const [showZones, setShowZones] = useState({ storms: false, piracy: false, congestion: false })
  const [compareMode, setCompareMode] = useState(false)
  const [selectedRoute, setSelectedRoute] = useState('fastest')
  const [showHeatmap, setShowHeatmap] = useState(false)
  const [heatmapPoints, setHeatmapPoints] = useState([])

  // Load risk zones once
  useEffect(() => {
    axios.get(`${API}/risk-zones`).then(r => setRiskZones(r.data)).catch(() => {})
    axios.get(`${API}/api/risk-heatmap`).then(r => setHeatmapPoints(r.data.points || [])).catch(() => {})
  }, [])

  const handleCalculate = async () => {
    setLoading(true)
    setError(null)
    setResult(null)
    setSelectedRoute('fastest')
    try {
      const res = await axios.post(`${API}/calculate-risk`, {
        origin_port: origin,
        destination_port: destination,
      })
      setResult(res.data)
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to calculate. Ensure the backend is running.')
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  // Helpers for the selected alternative route data
  const selRouteData = result?.routes?.[selectedRoute]
  const selMetrics = result?.metrics?.[selectedRoute]
  const selRisk = compareMode && selRouteData ? selRouteData.risk : result?.risk

  // Build map route layers for compare mode
  const compareMapRoutes = result?.routes
    ? Object.entries(result.routes).map(([type, rd]) => ({
        coordinates: rd.coordinates,
        color: ROUTE_COLORS[type],
        name: `${ROUTE_LABELS[type]} Route`,
        distance: result.metrics?.[type]
          ? `${result.metrics[type].distance_nm.toLocaleString()} NM`
          : '',
        highlighted: type === selectedRoute,
      }))
    : []

  return (
    <div className="create-route-page">
      <div className="container">
        <div className="page-header">
          <span className="section-tag">Custom Analysis</span>
          <h1>Create New Route</h1>
          <p>Generate a maritime voyage risk analysis between any two ports.</p>
        </div>

        <RouteSelector
          origin={origin}
          destination={destination}
          onOriginChange={setOrigin}
          onDestinationChange={setDestination}
          onCalculate={handleCalculate}
          loading={loading}
        />

        {/* Compare Routes toggle */}
        <div className="compare-toggle-bar">
          <label className="compare-toggle-label">
            <input
              type="checkbox"
              checked={compareMode}
              onChange={() => { setCompareMode(m => !m); setSelectedRoute('fastest') }}
            />
            <span className="compare-toggle-switch" />
            <span className="compare-toggle-text">Compare Routes</span>
          </label>
          {compareMode && (
            <span className="compare-hint">Showing fastest, safest &amp; balanced routes side-by-side</span>
          )}
        </div>

        {error && (
          <div className="error-banner">
            <span className="error-icon">⚠</span>
            <span>{error}</span>
          </div>
        )}

        {result && (
          <div className="result-section animate-fade-in-up">
            {/* Route Statistics Bar */}
            <div className="route-stats-bar">
              <div className="stats-route-name">
                <span className="port-tag origin">{result.route.origin}</span>
                <span className="route-connector">
                  <svg width="40" height="12" viewBox="0 0 40 12">
                    <line x1="0" y1="6" x2="30" y2="6" stroke="#00C2FF" strokeWidth="2" strokeDasharray="4 2"/>
                    <polygon points="28,2 36,6 28,10" fill="#00C2FF"/>
                  </svg>
                </span>
                <span className="port-tag dest">{result.route.destination}</span>
              </div>
              <div className="stats-grid">
                <div className="stat-block">
                  <span className="stat-icon">📏</span>
                  <div>
                    <span className="stat-number">{(compareMode && selMetrics ? selMetrics.distance_nm : result.route.total_distance_nm)?.toLocaleString()}</span>
                    <span className="stat-unit">nautical miles</span>
                  </div>
                </div>
                <div className="stat-block">
                  <span className="stat-icon">⏱️</span>
                  <div>
                    <span className="stat-number">{compareMode && selMetrics ? (selMetrics.duration_hours / 24).toFixed(1) : result.route.estimated_duration_days}</span>
                    <span className="stat-unit">days</span>
                  </div>
                </div>
                <div className="stat-block">
                  <span className="stat-icon">📍</span>
                  <div>
                    <span className="stat-number">{compareMode && selRouteData ? selRouteData.coordinates.length : result.route.num_waypoints}</span>
                    <span className="stat-unit">waypoints</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Route Strategy Tabs (visible when compare mode is on) */}
            {compareMode && result.routes && (
              <div className="route-strategy-tabs">
                {['fastest', 'safest', 'balanced'].map(type => (
                  <button
                    key={type}
                    className={`strategy-tab ${selectedRoute === type ? 'strategy-tab--active' : ''}`}
                    style={{ '--tab-color': ROUTE_COLORS[type] }}
                    onClick={() => setSelectedRoute(type)}
                  >
                    <span className="tab-dot" style={{ background: ROUTE_COLORS[type] }} />
                    {ROUTE_LABELS[type]}
                    {result.metrics?.[type] && (
                      <span className="tab-risk">{result.metrics[type].risk_score}</span>
                    )}
                  </button>
                ))}
              </div>
            )}

            {/* Zone Toggles */}
            <div className="zone-toggles">
              <span className="toggle-heading">Layers</span>
              <label className="toggle-label">
                <input type="checkbox" checked={showZones.storms} onChange={() => setShowZones(z => ({ ...z, storms: !z.storms }))} />
                <span className="toggle-dot storm" /> Storm Zones
              </label>
              <label className="toggle-label">
                <input type="checkbox" checked={showZones.piracy} onChange={() => setShowZones(z => ({ ...z, piracy: !z.piracy }))} />
                <span className="toggle-dot piracy" /> Piracy Zones
              </label>
              <label className="toggle-label">
                <input type="checkbox" checked={showZones.congestion} onChange={() => setShowZones(z => ({ ...z, congestion: !z.congestion }))} />
                <span className="toggle-dot congestion" /> Congestion Zones
              </label>
              <label className="toggle-label">
                <input type="checkbox" checked={showHeatmap} onChange={() => setShowHeatmap(h => !h)} />
                <span className="toggle-dot heatmap" /> Risk Heatmap
              </label>
            </div>

            {/* Map & Risk Panel */}
            <div className="route-content-grid">
              <div className="map-column">
                <MapView
                  height="600px"
                  riskSegments={compareMode ? [] : (result.risk?.risk_segments || [])}
                  routes={compareMode ? compareMapRoutes : []}
                  highlightedRoute={compareMode ? selectedRoute : null}
                  stormZones={showZones.storms && riskZones ? riskZones.storm_zones : []}
                  piracyZones={showZones.piracy && riskZones ? riskZones.piracy_zones : []}
                  congestionZones={showZones.congestion && riskZones ? riskZones.congestion_zones : []}
                  riskMarkers={compareMode ? [] : (result.risk?.point_risks || [])}
                  routeCoordinates={compareMode ? [] : (result.route?.coordinates || [])}
                  fitBounds={[result.route.origin_coords, result.route.destination_coords]}
                  showHeatmap={showHeatmap}
                  heatmapPoints={heatmapPoints}
                  showVessel={!compareMode}
                />
                <div className="map-legend">
                  {compareMode ? (
                    <>
                      <div className="legend-title">Route Types</div>
                      <div className="legend-items">
                        <span className="legend-item"><span className="dot" style={{ background: '#3b82f6', boxShadow: '0 0 6px #3b82f6' }} /> Fastest</span>
                        <span className="legend-item"><span className="dot" style={{ background: '#22c55e', boxShadow: '0 0 6px #22c55e' }} /> Safest</span>
                        <span className="legend-item"><span className="dot" style={{ background: '#eab308', boxShadow: '0 0 6px #eab308' }} /> Balanced</span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="legend-title">Risk Level</div>
                      <div className="legend-items">
                        <span className="legend-item"><span className="dot" style={{ background: '#22c55e', boxShadow: '0 0 6px #22c55e' }} /> Low</span>
                        <span className="legend-item"><span className="dot" style={{ background: '#84cc16', boxShadow: '0 0 6px #84cc16' }} /> Low-Med</span>
                        <span className="legend-item"><span className="dot" style={{ background: '#eab308', boxShadow: '0 0 6px #eab308' }} /> Medium</span>
                        <span className="legend-item"><span className="dot" style={{ background: '#f97316', boxShadow: '0 0 6px #f97316' }} /> High</span>
                        <span className="legend-item"><span className="dot" style={{ background: '#ef4444', boxShadow: '0 0 6px #ef4444' }} /> Critical</span>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Right panel: Risk Score Gauge + Key Drivers + Anomaly Detection only */}
              <div className="risk-column">
                <RiskPanel
                  riskData={selRisk}
                  explanation={result.explanation}
                  anomalies={result.anomalies}
                  riskBreakdown={result.risk_breakdown}
                  equationSteps={result.equation_steps}
                />
              </div>

              {/* Details row: fills the empty space under the map */}
              <div className="details-row">
                {/* Route Comparison Card */}
                {compareMode && result.metrics && (
                  <div className="compare-table-card details-card">
                    <h4><span className="pred-icon">📊</span> Route Comparison</h4>
                    <table className="compare-table">
                      <thead>
                        <tr>
                          <th>Route</th>
                          <th>Distance</th>
                          <th>Duration</th>
                          <th>Risk Score</th>
                        </tr>
                      </thead>
                      <tbody>
                        {['fastest', 'safest', 'balanced'].map(type => {
                          const m = result.metrics[type]
                          if (!m) return null
                          const isBest = ['fastest', 'safest', 'balanced'].every(
                            t => !result.metrics[t] || m.risk_score <= result.metrics[t].risk_score
                          )
                          return (
                            <tr
                              key={type}
                              className={`compare-row ${selectedRoute === type ? 'compare-row--selected' : ''} ${isBest ? 'compare-row--best' : ''}`}
                              onClick={() => setSelectedRoute(type)}
                            >
                              <td>
                                <span className="route-type-dot" style={{ background: ROUTE_COLORS[type] }} />
                                {ROUTE_LABELS[type]}
                              </td>
                              <td>{m.distance_nm.toLocaleString()} nm</td>
                              <td>{(m.duration_hours / 24).toFixed(1)} days</td>
                              <td>
                                <span className={`risk-badge risk-badge--${m.risk_score < 30 ? 'low' : m.risk_score < 50 ? 'med' : m.risk_score < 70 ? 'high' : 'critical'}`}>
                                  {m.risk_score}
                                </span>
                                {isBest && <span className="best-badge">Best</span>}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* AI Prediction Card */}
                {result.ai_prediction && (
                  <div className="ai-prediction-card details-card">
                    <h4>
                      <span className="pred-icon">🤖</span>
                      AI Risk Prediction
                      <span className="section-badge">Random Forest</span>
                    </h4>
                    <p className="pred-context">
                      The Random Forest model predicts a voyage risk of <strong>{result.ai_prediction.predicted_risk}</strong> based
                      on environmental conditions, vessel characteristics, and historical maritime incident data.
                    </p>
                    <div className="prediction-score">
                      <span className="pred-value">{result.ai_prediction.predicted_risk}</span>
                      <span className="pred-label">Predicted Risk</span>
                      <span className="pred-confidence">
                        Confidence: {(result.ai_prediction.confidence * 100).toFixed(0)}%
                      </span>
                    </div>
                    <div className="prediction-features">
                      {result.ai_prediction.feature_contributions.slice(0, 5).map((feat, i) => (
                        <div key={i} className="pred-feature">
                          <span className="pf-name">{feat.feature}</span>
                          <span className="pf-contribution">+{feat.contribution}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Voyage Insights Card */}
                <div className="voyage-insights-card details-card">
                  <h4><span className="pred-icon">🧭</span> Voyage Insights</h4>
                  <div className="insights-grid">
                    <div className="insight-item">
                      <span className="insight-label">Origin</span>
                      <span className="insight-value">{result.route.origin}</span>
                    </div>
                    <div className="insight-item">
                      <span className="insight-label">Destination</span>
                      <span className="insight-value">{result.route.destination}</span>
                    </div>
                    <div className="insight-item">
                      <span className="insight-label">Distance</span>
                      <span className="insight-value">{result.route.total_distance_nm?.toLocaleString()} nm</span>
                    </div>
                    <div className="insight-item">
                      <span className="insight-label">Duration</span>
                      <span className="insight-value">{result.route.estimated_duration_days} days</span>
                    </div>
                    <div className="insight-item">
                      <span className="insight-label">Waypoints</span>
                      <span className="insight-value">{result.route.num_waypoints}</span>
                    </div>
                    <div className="insight-item">
                      <span className="insight-label">Avg Speed</span>
                      <span className="insight-value">14 knots</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
