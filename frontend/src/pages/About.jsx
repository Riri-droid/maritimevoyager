import './About.css'

const team = [
  { name: 'AI Navigation Lead', role: 'Route Engine & Risk Models', avatar: '🧑‍✈️', desc: 'Designed the maritime route generation system and risk zone evaluation engine.' },
  { name: 'ML Engineer', role: 'Anomaly Detection & SHAP', avatar: '🧑‍💻', desc: 'Built the Isolation Forest anomaly detection and SHAP explainability pipeline.' },
  { name: 'Frontend Developer', role: 'React & Map Visualization', avatar: '🎨', desc: 'Created the interactive dashboard with Leaflet.js map visualizations.' },
  { name: 'Data Scientist', role: 'Data Pipeline & Analysis', avatar: '📊', desc: 'Processed AIS, weather, and incident datasets for model training.' },
]

const datasets = [
  { name: 'AIS Vessel Movement Data', source: 'MarineCadastre', url: 'https://marinecadastre.gov/ais/', desc: 'Vessel position, speed, and movement tracks from US waters.' },
  { name: 'NOAA Marine Weather', source: 'NOAA', url: 'https://www.noaa.gov/', desc: 'Storm, ocean conditions, and weather forecast data.' },
  { name: 'EM-DAT Disaster Database', source: 'EM-DAT', url: 'https://www.emdat.be/', desc: 'Maritime accidents, natural disasters, and historical incident records.' },
  { name: 'IMB Piracy Reports', source: 'ICC-IMB', url: '#', desc: 'International Maritime Bureau piracy and armed robbery reports.' },
  { name: 'Port Traffic Statistics', source: 'UNCTAD', url: '#', desc: 'Global maritime trade statistics and port throughput data.' },
]

export default function About() {
  return (
    <div className="about-page">
      <div className="container">
        {/* Header */}
        <div className="page-header">
          <span className="section-tag">About the Project</span>
          <h1>VoyageRisk AI</h1>
          <p>A prototype maritime intelligence platform for voyage risk analysis.</p>
        </div>

        {/* Overview */}
        <section className="about-section">
          <h2>Project Overview</h2>
          <div className="overview-content">
            <p>
              <strong>VoyageRisk AI</strong> is a prototype maritime intelligence platform designed
              to help insurers and maritime operators evaluate voyage risk using AI and geospatial
              analytics. The system analyzes ship routes and evaluates voyage risk using environmental,
              operational, and maritime incident data.
            </p>
            <p>
              The platform combines vessel movement data, weather conditions, piracy incidents, port
              congestion patterns, and historical maritime incidents to calculate dynamic voyage risk
              scores and visualize risks along maritime routes.
            </p>
            <p>
              This project was developed as a prototype demonstration showcasing how AI and data
              analytics can transform maritime risk assessment from static historical models to
              dynamic, real-time intelligence systems.
            </p>
          </div>
        </section>

        {/* Tech Stack */}
        <section className="about-section">
          <h2>Technology Stack</h2>
          <div className="tech-grid">
            {[
              { category: 'Frontend', items: ['React 18', 'Vite', 'React Router', 'Leaflet.js'], icon: '⚛️' },
              { category: 'Backend', items: ['Python', 'FastAPI', 'Uvicorn', 'Pydantic'], icon: '🐍' },
              { category: 'AI / ML', items: ['Isolation Forest', 'Random Forest', 'SHAP', 'Scikit-learn'], icon: '🧠' },
              { category: 'Data', items: ['NumPy', 'Pandas', 'Geospatial Analysis', 'AIS Processing'], icon: '📊' },
              { category: 'Mapping', items: ['Leaflet.js', 'React-Leaflet', 'CARTO Tiles', 'GeoJSON'], icon: '🗺️' },
              { category: 'DevOps', items: ['Vite Build', 'CORS Middleware', 'REST API', 'Hot Reload'], icon: '🔧' },
            ].map((tech, i) => (
              <div key={i} className="tech-card">
                <span className="tech-icon">{tech.icon}</span>
                <h3>{tech.category}</h3>
                <ul>
                  {tech.items.map((item, j) => (
                    <li key={j}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* AI Models */}
        <section className="about-section">
          <h2>AI Models</h2>
          <div className="models-grid">
            <div className="model-card">
              <div className="model-header">
                <span className="model-icon">🌲</span>
                <h3>Isolation Forest</h3>
                <span className="model-badge">Anomaly Detection</span>
              </div>
              <p>
                Detects abnormal vessel behavior including unexpected speed deviations,
                unusual course changes, AIS transmission gaps, and route deviations.
                Flags anomalous waypoints along the voyage path.
              </p>
            </div>
            <div className="model-card">
              <div className="model-header">
                <span className="model-icon">🎯</span>
                <h3>Random Forest</h3>
                <span className="model-badge">Risk Prediction</span>
              </div>
              <p>
                Predicts voyage risk scores based on environmental severity, piracy proximity,
                traffic density, vessel characteristics, seasonal factors, and route complexity.
                Outputs feature-weighted risk predictions.
              </p>
            </div>
            <div className="model-card">
              <div className="model-header">
                <span className="model-icon">💡</span>
                <h3>SHAP Explainability</h3>
                <span className="model-badge">Interpretable AI</span>
              </div>
              <p>
                Provides transparent explanations of risk predictions by calculating SHAP values
                for each risk factor. Shows which factors increase or decrease the voyage risk
                score and by how much.
              </p>
            </div>
          </div>
        </section>

        {/* Risk Formula */}
        <section className="about-section">
          <h2>Risk Calculation</h2>
          <div className="formula-card">
            <div className="formula-display">
              <span className="formula-label">Voyage Risk Score =</span>
              <div className="formula-terms">
                <span className="term"><span className="weight">0.35</span> × Weather Risk</span>
                <span className="operator">+</span>
                <span className="term"><span className="weight">0.30</span> × Piracy Risk</span>
                <span className="operator">+</span>
                <span className="term"><span className="weight">0.20</span> × Congestion Risk</span>
                <span className="operator">+</span>
                <span className="term"><span className="weight">0.15</span> × Incident Risk</span>
              </div>
            </div>
            <p className="formula-note">
              Each risk factor is computed based on proximity to known risk zones, zone severity, and
              the inverse distance weighting of nearby threats. The final voyage score combines average
              segment risk (60%) and peak risk (40%).
            </p>
          </div>
        </section>

        {/* Datasets */}
        <section className="about-section">
          <h2>Datasets</h2>
          <div className="datasets-list">
            {datasets.map((ds, i) => (
              <div key={i} className="dataset-item">
                <div className="ds-info">
                  <h4>{ds.name}</h4>
                  <p>{ds.desc}</p>
                </div>
                <a
                  href={ds.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ds-source"
                >
                  {ds.source} ↗
                </a>
              </div>
            ))}
          </div>
        </section>

        {/* Team */}
        <section className="about-section">
          <h2>Team</h2>
          <div className="team-grid">
            {team.map((member, i) => (
              <div key={i} className="team-card">
                <div className="team-avatar">{member.avatar}</div>
                <h3>{member.name}</h3>
                <span className="team-role">{member.role}</span>
                <p>{member.desc}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
