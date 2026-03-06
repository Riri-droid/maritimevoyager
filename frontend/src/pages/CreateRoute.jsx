import { useState, useEffect } from 'react'
import axios from 'axios'
import MapView from '../components/MapView'
import RiskPanel from '../components/RiskPanel'
import RouteSelector from '../components/RouteSelector'
import './CreateRoute.css'

const API = import.meta.env.VITE_API_URL || 'http://localhost:8000'

export default function CreateRoute() {
  const [origin, setOrigin] = useState('')
  const [destination, setDestination] = useState('')
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [riskZones, setRiskZones] = useState(null)
  const [showZones, setShowZones] = useState({ storms: true, piracy: true, congestion: true })

  // Load risk zones once
  useEffect(() => {
    axios.get(`${API}/risk-zones`).then(r => setRiskZones(r.data)).catch(() => {})
  }, [])

  const handleCalculate = async () => {
    setLoading(true)
    setError(null)
    setResult(null)
    try {
      const res = await axios.post(`${API}/calculate-risk`, {
        origin_port: origin,
        destination_port: destination,
      })
      setResult(res.data)
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to calculate risk. Ensure the backend is running.')
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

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
                    <span className="stat-number">{result.route.total_distance_nm?.toLocaleString()}</span>
                    <span className="stat-unit">nautical miles</span>
                  </div>
                </div>
                <div className="stat-block">
                  <span className="stat-icon">⏱️</span>
                  <div>
                    <span className="stat-number">{result.route.estimated_duration_days}</span>
                    <span className="stat-unit">days</span>
                  </div>
                </div>
                <div className="stat-block">
                  <span className="stat-icon">📍</span>
                  <div>
                    <span className="stat-number">{result.route.num_waypoints}</span>
                    <span className="stat-unit">waypoints</span>
                  </div>
                </div>
              </div>
            </div>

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
            </div>

            {/* Map & Risk Panel */}
            <div className="route-content-grid">
              <div className="map-column">
                <MapView
                  height="600px"
                  riskSegments={result.risk?.risk_segments || []}
                  stormZones={showZones.storms && riskZones ? riskZones.storm_zones : []}
                  piracyZones={showZones.piracy && riskZones ? riskZones.piracy_zones : []}
                  congestionZones={showZones.congestion && riskZones ? riskZones.congestion_zones : []}
                  riskMarkers={result.risk?.point_risks || []}
                  routeCoordinates={result.route?.coordinates || []}
                  fitBounds={[result.route.origin_coords, result.route.destination_coords]}
                  showHeatmap={true}
                  showVessel={true}
                />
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
                  riskData={result.risk}
                  explanation={result.explanation}
                  anomalies={result.anomalies}
                />

                {/* AI Prediction */}
                {result.ai_prediction && (
                  <div className="ai-prediction-card">
                    <h4>
                      <span className="pred-icon">🤖</span>
                      AI Risk Prediction
                      <span className="section-badge">Random Forest</span>
                    </h4>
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
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
