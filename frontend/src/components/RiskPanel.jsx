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

export default function RiskPanel({ riskData, explanation, anomalies, riskBreakdown, equationSteps, className = '' }) {
  const [aiExpanded, setAiExpanded] = useState(false)
  const [calcExpanded, setCalcExpanded] = useState(false)

  if (!riskData) return null

  const {
    voyage_risk_score,
    risk_category,
    risk_color,
    average_risk,
    max_risk,
    high_risk_segments,
    total_segments,
    risk_drivers,
    explanations,
  } = riskData

  // Build sorted factor list from breakdown dict
  const breakdownFactors = riskBreakdown
    ? Object.values(riskBreakdown).sort((a, b) => b.contribution - a.contribution)
    : []
  const breakdownTotal = breakdownFactors.reduce((s, f) => s + f.contribution, 0)

  return (
    <div className={`risk-panel ${className}`}>
      {/* SVG Gauge */}
      <div className="risk-score-card">
        <RiskGauge score={voyage_risk_score} color={risk_color} category={risk_category} />
        <div className="risk-score-meta">
          <h3 className="risk-category-label" style={{ color: risk_color }}>
            {risk_category} Risk
          </h3>
          <div className="risk-stats-row">
            <div className="stat-chip">
              <span className="stat-label">AVG</span>
              <span className="stat-value">{average_risk}%</span>
            </div>
            <div className="stat-chip">
              <span className="stat-label">PEAK</span>
              <span className="stat-value" style={{ color: max_risk > 60 ? '#ef4444' : 'inherit' }}>
                {max_risk}%
              </span>
            </div>
            <div className="stat-chip">
              <span className="stat-label">HIGH-RISK</span>
              <span className="stat-value">{high_risk_segments}/{total_segments}</span>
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
                  {driver.mitigation && driver.mitigation.length > 0 && (
                    <div className="mitigation-block">
                      <div className="mitigation-heading">
                        <span className="mitigation-icon">🛡️</span>
                        Mitigation Strategies
                      </div>
                      <ul className="mitigation-list">
                        {driver.mitigation.map((action, j) => (
                          <li key={j} className="mitigation-item">{action}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Explain Risk Calculation - Expandable */}
      {breakdownFactors.length > 0 && (
        <div className="risk-section">
          <button
            className="section-title section-title-btn"
            onClick={() => setCalcExpanded(!calcExpanded)}
          >
            <span className="section-title-icon">📐</span>
            Explain Risk Calculation
            <span className={`expand-arrow ${calcExpanded ? 'expanded' : ''}`}>▾</span>
          </button>

          <div className={`calc-explanation-body ${calcExpanded ? 'expanded' : ''}`}>
            <p className="explanation-text">
              The voyage risk score is computed using a weighted model combining environmental,
              operational, and geopolitical risk signals along the planned route.
            </p>

            {/* Factor table */}
            <table className="calc-table">
              <thead>
                <tr>
                  <th>Factor</th>
                  <th>Weight</th>
                  <th>Score</th>
                  <th>Contribution</th>
                </tr>
              </thead>
              <tbody>
                {breakdownFactors.map((f, i) => {
                  const barColor = f.contribution > 10 ? '#ef4444'
                    : f.contribution > 5 ? '#f97316'
                    : f.contribution > 2 ? '#eab308'
                    : '#22c55e'
                  return (
                    <tr key={i}>
                      <td className="calc-cell-factor">{f.label}</td>
                      <td className="calc-cell-weight">{(f.weight * 100).toFixed(0)}%</td>
                      <td className="calc-cell-score">{f.score}</td>
                      <td className="calc-cell-contrib" style={{ color: barColor }}>+{f.contribution}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>

            {/* Visual bars */}
            <div className="calc-factors">
              {breakdownFactors.map((f, i) => {
                const barColor = f.contribution > 10 ? '#ef4444'
                  : f.contribution > 5 ? '#f97316'
                  : f.contribution > 2 ? '#eab308'
                  : '#22c55e'
                const maxContribution = Math.max(...breakdownFactors.map(x => x.contribution), 1)
                const barPct = Math.min((f.contribution / maxContribution) * 100, 100)
                return (
                  <div key={i} className="calc-factor-item">
                    <div className="calc-factor-header">
                      <span className="calc-factor-name">{f.label}</span>
                      <span className="calc-factor-value" style={{ color: barColor }}>
                        {f.contribution}
                      </span>
                    </div>
                    <div className="calc-bar-track">
                      <AnimatedBar value={barPct} color={barColor} delay={i * 80} />
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="calc-formula">
              <span className="formula-label">Formula</span>
              <code className="formula-code">Final Voyage Risk = Σ (factor_score × factor_weight)</code>
            </div>

            {/* Step-by-step calculation */}
            {equationSteps && equationSteps.equation_substitution && (
              <div className="calc-steps">
                <div className="calc-step-title">Calculation Breakdown</div>

                <div className="calc-step">
                  <span className="calc-step-num">Step 1</span>
                  <span className="calc-step-label">Substitute values</span>
                  <div className="calc-step-body">
                    <span className="calc-eq-lhs">Risk =</span>
                    <div className="calc-eq-terms">
                      {equationSteps.equation_substitution.split(' + ').map((term, i, arr) => (
                        <span key={i} className="calc-eq-term">
                          <code>{term}</code>{i < arr.length - 1 ? <span className="calc-plus"> +</span> : null}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="calc-step">
                  <span className="calc-step-num">Step 2</span>
                  <span className="calc-step-label">Multiply each term</span>
                  <div className="calc-step-body">
                    <span className="calc-eq-lhs">Risk =</span>
                    <code className="calc-eq-flat">{equationSteps.equation_multiplication}</code>
                  </div>
                </div>

                <div className="calc-step calc-step--result">
                  <span className="calc-step-num">Step 3</span>
                  <span className="calc-step-label">Sum</span>
                  <div className="calc-step-body">
                    <span className="calc-eq-lhs">Risk =</span>
                    <span className="calc-step-final" style={{ color: risk_color }}>
                      {equationSteps.final_sum}
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div className="calc-total">
              <span className="calc-total-label">Calculated Risk Score</span>
              <span className="calc-total-value" style={{ color: risk_color }}>
                {breakdownTotal.toFixed(1)}
              </span>
            </div>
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
