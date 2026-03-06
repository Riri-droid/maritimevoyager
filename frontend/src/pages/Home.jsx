import { Link } from 'react-router-dom'
import { useState, useEffect, useRef } from 'react'
import './Home.css'

/* ── Animated Counter Hook ── */
function useCounter(target, duration = 2000, startOnView = true) {
  const [count, setCount] = useState(0)
  const [started, setStarted] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!startOnView) {
      setStarted(true)
      return
    }
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) setStarted(true) },
      { threshold: 0.3 }
    )
    if (ref.current) observer.observe(ref.current)
    return () => observer.disconnect()
  }, [startOnView])

  useEffect(() => {
    if (!started) return
    const isNumber = typeof target === 'number'
    const end = isNumber ? target : parseInt(target) || 0
    if (end === 0) { setCount(0); return }
    
    let startTime = null
    const animate = (ts) => {
      if (!startTime) startTime = ts
      const elapsed = ts - startTime
      const progress = Math.min(elapsed / duration, 1)
      const eased = 1 - Math.pow(1 - progress, 3) // ease-out cubic
      setCount(Math.round(eased * end))
      if (progress < 1) requestAnimationFrame(animate)
    }
    requestAnimationFrame(animate)
  }, [started, target, duration])

  return { count, ref }
}

function AnimatedStat({ value, label, suffix = '' }) {
  const isNumeric = /^\d+/.test(value)
  const numPart = parseInt(value) || 0
  const textSuffix = isNumeric ? value.replace(/^\d+/, '') : ''
  const { count, ref } = useCounter(numPart, 1800)
  
  return (
    <div className="hero-stat" ref={ref}>
      <span className="hero-stat-value">
        {isNumeric ? `${count}${textSuffix}${suffix}` : value}
      </span>
      <span className="hero-stat-label">{label}</span>
    </div>
  )
}

const features = [
  {
    icon: '📊',
    title: 'Voyage Risk Scoring',
    desc: 'Dynamic risk scores computed from weather, piracy, congestion, and historical maritime incident data.',
  },
  {
    icon: '🗺️',
    title: 'Maritime Route Visualization',
    desc: 'Interactive maps showing risk-colored route segments, storm zones, and piracy hotspots.',
  },
  {
    icon: '🔍',
    title: 'Anomaly Detection',
    desc: 'Isolation Forest models detect abnormal vessel behavior and route deviations in real time.',
  },
  {
    icon: '🤖',
    title: 'AI-Based Risk Prediction',
    desc: 'Random Forest classifiers predict voyage risk using environmental and operational features.',
  },
  {
    icon: '💡',
    title: 'Explainable Insights',
    desc: 'SHAP-powered explanations reveal which factors contribute most to each risk score.',
  },
  {
    icon: '🌐',
    title: 'Multi-Source Intelligence',
    desc: 'Integrates AIS data, NOAA weather, EM-DAT incidents, and piracy reports.',
  },
]

export default function Home() {
  return (
    <div className="home">
      {/* ─── Hero ─── */}
      <section className="hero">
        <div className="hero-bg">
          <div className="hero-grid-overlay" />
          <div className="hero-glow-orb orb-1" />
          <div className="hero-glow-orb orb-2" />
        </div>
        <div className="container hero-content">
          <div className="hero-badge">
            <span className="badge-pulse" />
            Maritime Intelligence Platform
          </div>
          <h1 className="hero-title">
            AI-Driven Maritime<br />
            <span className="text-accent">Voyage Risk Intelligence</span>
          </h1>
          <p className="hero-subtitle">
            A real-time maritime risk analysis platform that helps insurers and
            maritime operators understand voyage risk using AI and geospatial intelligence.
          </p>
          <div className="hero-actions">
            <Link to="/existing-routes" className="btn btn-primary">
              <span className="btn-glow" />
              Explore Existing Routes
            </Link>
            <Link to="/create-route" className="btn btn-outline">
              Create New Route
            </Link>
          </div>
          <div className="hero-stats">
            <AnimatedStat value="6+" label="Risk Zones Tracked" />
            <AnimatedStat value="12" label="Global Ports" />
            <AnimatedStat value="3" label="AI Models" />
            <AnimatedStat value="100%" label="Explainable AI" />
          </div>
        </div>
      </section>

      {/* ─── Problem ─── */}
      <section className="section section-problem">
        <div className="container">
          <div className="section-header">
            <span className="section-tag">The Problem</span>
            <h2>Maritime Risk Is Under-Analyzed</h2>
            <p className="section-desc">
              Global maritime routes face unprecedented risks that traditional
              insurance models fail to capture.
            </p>
          </div>
          <div className="problem-grid">
            {[
              { icon: '⛈', title: 'Extreme Weather', text: 'Cyclones, typhoons, and storm surges disrupt shipping lanes and endanger vessels.' },
              { icon: '☠️', title: 'Piracy Threats', text: 'Armed attacks in Gulf of Aden, Gulf of Guinea, and Southeast Asian waters threaten crew and cargo.' },
              { icon: '🚢', title: 'Port Congestion', text: 'Critical chokepoints like Suez Canal and Singapore Strait create bottlenecks and delays.' },
              { icon: '🌍', title: 'Geopolitical Disruptions', text: 'Conflicts and sanctions force route diversions, increasing transit times and costs.' },
            ].map((item, i) => (
              <div key={i} className="problem-card" style={{ animationDelay: `${i * 0.1}s` }}>
                <span className="problem-icon">{item.icon}</span>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Solution ─── */}
      <section className="section section-solution">
        <div className="container">
          <div className="section-header">
            <span className="section-tag">Our Solution</span>
            <h2>Intelligent Voyage Risk Analysis</h2>
            <p className="section-desc">
              VoyageRisk AI integrates vessel tracking, weather intelligence,
              maritime incidents, and machine learning to dynamically analyze
              voyage safety and quantify risk.
            </p>
          </div>
          <div className="solution-flow">
            {[
              { step: '01', title: 'Route Generation', desc: 'Generate realistic maritime routes using port coordinates and waypoint interpolation.' },
              { step: '02', title: 'Risk Zone Analysis', desc: 'Evaluate each waypoint against storm, piracy, congestion, and incident zones.' },
              { step: '03', title: 'AI Risk Scoring', desc: 'Random Forest models predict composite risk from multi-dimensional features.' },
              { step: '04', title: 'Explainable Insights', desc: 'SHAP analysis reveals factor contributions for transparent decision-making.' },
            ].map((item, i) => (
              <div key={i} className="solution-step">
                <div className="step-number">{item.step}</div>
                <h3>{item.title}</h3>
                <p>{item.desc}</p>
                <div className="step-connector" />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Features ─── */}
      <section className="section section-features">
        <div className="container">
          <div className="section-header">
            <span className="section-tag">Features</span>
            <h2>Comprehensive Risk Intelligence</h2>
          </div>
          <div className="features-grid">
            {features.map((f, i) => (
              <div key={i} className="feature-card" style={{ animationDelay: `${i * 0.08}s` }}>
                <span className="feature-icon">{f.icon}</span>
                <h3>{f.title}</h3>
                <p>{f.desc}</p>
                <div className="feature-card-glow" />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── CTA ─── */}
      <section className="section section-cta">
        <div className="container cta-content">
          <h2>Ready to Analyze Maritime Risk?</h2>
          <p>Explore predefined routes or create custom voyage risk assessments.</p>
          <div className="hero-actions">
            <Link to="/existing-routes" className="btn btn-primary">
              Explore Existing Routes
            </Link>
            <Link to="/create-route" className="btn btn-outline">
              Create New Route
            </Link>
          </div>
        </div>
      </section>

      {/* ─── Footer ─── */}
      <footer className="footer">
        <div className="container footer-inner">
          <div className="footer-brand">
            <span>⚓ VoyageRisk<span className="text-accent">AI</span></span>
            <p>AI-Driven Maritime Voyage Risk Intelligence</p>
          </div>
          <div className="footer-links">
            <Link to="/">Home</Link>
            <Link to="/existing-routes">Existing Routes</Link>
            <Link to="/create-route">Create Route</Link>
            <Link to="/about">About</Link>
          </div>
          <p className="footer-copy">© 2025 VoyageRisk AI — Prototype Demonstration</p>
        </div>
      </footer>
    </div>
  )
}
