import { useState, useEffect, useRef } from 'react'
import './RiskPanel.css'

/* ── Animated SVG Risk Gauge ── */
function RiskGauge({ score, color, category }) {
  const [animatedScore, setAnimatedScore] = useState(0)
  const radius = 54
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (animatedScore / 100) * circumference

  useEffect(() => {
    setAnimatedScore(0)
    const timer = setTimeout(() => setAnimatedScore(score), 50)
    return () => clearTimeout(timer)
  }, [score])

  return (
    <div className="risk-gauge">
      <svg viewBox="0 0 128 128" className="gauge-svg">
        {/* Background track */}
        <circle
          cx="64" cy="64" r={radius}
          fill="none"
          stroke="rgba(100,130,180,0.1)"
          strokeWidth="8"
        />
        {/* Glow ring */}
        <circle
          cx="64" cy="64" r={radius}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform="rotate(-90 64 64)"
          style={{
            transition: 'stroke-dashoffset 1.5s ease-out',
            filter: `drop-shadow(0 0 8px ${color})`,
          }}
        />
        {/* Score text */}
        <text x="64" y="56" textAnchor="middle" className="gauge-score" fill={color}>
          {animatedScore}
        </text>
        <text x="64" y="72" textAnchor="middle" className="gauge-max" fill="#5a6f8e">
          / 100
        </text>
        <text x="64" y="92" textAnchor="middle" className="gauge-category" fill={color}>
          {category}
        </text>
      </svg>
    </div>
  )
}

/* ── Animated Bar ── */
function AnimatedBar({ value, color, delay = 0 }) {
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const timer = setTimeout(() => setWidth(Math.min(value, 100)), 100 + delay)
    return () => clearTimeout(timer)
  }, [value, delay])

  return (
    <div className="driver-bar-track">
      <div
        className="driver-bar-fill"
        style={{
          width: `${width}%`,
          background: `linear-gradient(90deg, ${color}, ${color}88)`,
          boxShadow: `0 0 8px ${color}55`,
        }}
      />
    </div>
  )
}

export default function RiskPanel({ riskData, explanation, anomalies, routeRisk, className = '' }) {
  const [aiExpanded, setAiExpanded] = useState(false)

  if (!riskData && !routeRisk) return null

  /* Unified risk values — routeRisk (from globe) takes priority */
  const score = routeRisk?.totalRisk ?? riskData?.voyage_risk_score ?? 0
  const avgRisk = routeRisk?.avgRisk ?? riskData?.average_risk ?? 0
  const peakRisk = routeRisk?.peakRisk ?? riskData?.max_risk ?? 0
  const highRiskPts = routeRisk?.highRiskPoints ?? riskData?.high_risk_segments ?? 0
  const totalPts = routeRisk?.totalPoints ?? riskData?.total_segments ?? 0
  const category = routeRisk
    ? (score > 60 ? 'Critical' : score > 40 ? 'High' : score > 20 ? 'Moderate' : 'Low')
    : (riskData?.risk_category ?? 'Low')
  const color = routeRisk
    ? (score > 60 ? '#ef4444' : score > 40 ? '#f97316' : score > 20 ? '#eab308' : '#22c55e')
    : (riskData?.risk_color ?? '#22c55e')

  const risk_drivers = riskData?.risk_drivers

  return (
    <div className={`risk-panel ${className}`}>
      {/* SVG Gauge */}
      <div className="risk-score-card">
        <RiskGauge score={score} color={color} category={category} />
        <div className="risk-score-meta">
          <h3 className="risk-category-label" style={{ color }}>
            {category} Risk
          </h3>
          <div className="risk-stats-row">
            <div className="stat-chip">
              <span className="stat-label">AVG</span>
              <span className="stat-value">{avgRisk}%</span>
            </div>
            <div className="stat-chip">
              <span className="stat-label">PEAK</span>
              <span className="stat-value" style={{ color: peakRisk > 60 ? '#ef4444' : 'inherit' }}>
                {peakRisk}%
              </span>
            </div>
            <div className="stat-chip">
              <span className="stat-label">HIGH-RISK</span>
              <span className="stat-value">{highRiskPts}/{totalPts}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Risk Drivers */}
      {risk_drivers && risk_drivers.length > 0 && (
        <div className="risk-section">
          <h4 className="section-title">
            <span className="section-title-icon">⚡</span>
            Key Risk Drivers
          </h4>
          <div className="risk-drivers">
            {risk_drivers.map((driver, i) => {
              const barColor = driver.risk_value > 60 ? '#ef4444'
                : driver.risk_value > 35 ? '#f97316'
                : '#eab308'
              return (
                <div key={i} className="driver-item">
                  <div className="driver-header">
                    <span className="driver-name">{driver.zone}</span>
                    <span className="driver-value" style={{ color: barColor }}>
                      +{driver.risk_value}
                    </span>
                  </div>
                  <AnimatedBar value={driver.risk_value} color={barColor} delay={i * 100} />
                  {driver.description && (
                    <p className="driver-desc">{driver.description}</p>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* AI Explanation - Expandable */}
      {explanation && explanation.explanations && (
        <div className="risk-section">
          <button
            className="section-title section-title-btn"
            onClick={() => setAiExpanded(!aiExpanded)}
          >
            <span className="section-title-icon">🧠</span>
            AI Risk Explanation
            <span className="section-badge">SHAP</span>
            <span className={`expand-arrow ${aiExpanded ? 'expanded' : ''}`}>▾</span>
          </button>
          
          <div className={`ai-explanation-body ${aiExpanded ? 'expanded' : ''}`}>
            <p className="explanation-text">{explanation.interpretation}</p>
            <div className="shap-contributions">
              {explanation.explanations.map((exp, i) => (
                <div key={i} className="shap-item">
                  <span className="shap-factor">{exp.factor}</span>
                  <span className={`shap-value ${exp.direction}`}>
                    {exp.shap_value > 0 ? '+' : ''}{exp.shap_value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Anomaly Detection */}
      {anomalies && (
        <div className="risk-section">
          <h4 className="section-title">
            <span className="section-title-icon">🔍</span>
            Anomaly Detection
            <span className="section-badge">Isolation Forest</span>
          </h4>
          <div className="anomaly-summary">
            <div className={`anomaly-status ${anomalies.is_route_anomalous ? 'anomalous' : 'normal'}`}>
              <span className="anomaly-icon">
                {anomalies.is_route_anomalous ? '⚠' : '✓'}
              </span>
              {anomalies.is_route_anomalous ? 'Anomalous Behavior Detected' : 'Normal Vessel Behavior'}
            </div>
            <p className="anomaly-count">
              {anomalies.anomaly_count} anomalies across {anomalies.total_points} waypoints
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
