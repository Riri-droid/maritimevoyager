# VoyageRisk AI

**AI-Driven Maritime Voyage Risk Intelligence**

A real-time maritime risk analysis platform that helps insurers and maritime operators understand voyage risk using AI and geospatial intelligence.

![VoyageRisk AI](https://img.shields.io/badge/VoyageRisk-AI-06b6d4?style=for-the-badge) ![React](https://img.shields.io/badge/React-19-61dafb?style=for-the-badge) ![FastAPI](https://img.shields.io/badge/FastAPI-0.135-009688?style=for-the-badge) ![Python](https://img.shields.io/badge/Python-3.11-3776ab?style=for-the-badge)

---

## Problem

Global maritime routes face unprecedented risks:

- **Extreme Weather** — Cyclones, typhoons, and storm surges disrupt shipping lanes
- **Piracy Threats** — Armed attacks in Gulf of Aden, Gulf of Guinea, and SE Asia
- **Port Congestion** — Critical chokepoints like Suez Canal and Singapore Strait
- **Geopolitical Disruptions** — Conflicts force costly route diversions

Traditional marine insurance relies on static historical data, failing to capture real-time voyage risks.

## Solution

VoyageRisk AI integrates **vessel tracking**, **weather intelligence**, **maritime incidents**, and **machine learning** to dynamically analyze voyage safety and quantify risk.

### Key Features

- **Voyage Risk Scoring** — Dynamic scores from weather, piracy, congestion, and incident data
- **Maritime Route Visualization** — Interactive maps with risk-colored route segments
- **Anomaly Detection** — Isolation Forest detects abnormal vessel behavior
- **AI Risk Prediction** — Random Forest predicts voyage risk from multi-dimensional features
- **Explainable Insights** — SHAP-powered explanations of risk factor contributions

---

## Quick Start

### Prerequisites

- Python 3.10+
- Node.js 18+
- npm

### Backend Setup

```bash
cd backend
pip install -r requirements.txt
python main.py
```

The API will start at `http://localhost:8000`.

### Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

The app will start at `http://localhost:5173`.

---

## Architecture

```
voyagerisk-ai/
├── backend/
│   ├── main.py                 # FastAPI application & endpoints
│   ├── route_engine.py         # Maritime route generation
│   ├── risk_engine.py          # Risk zone evaluation & scoring
│   ├── anomaly_detection.py    # AI models (Isolation Forest, Random Forest, SHAP)
│   ├── requirements.txt
│   └── data/
│       ├── ais_data.csv        # Sample AIS vessel movement data
│       ├── weather_data.csv    # Sample marine weather data
│       └── piracy_data.csv     # Sample piracy incident data
│
└── frontend/
    ├── src/
    │   ├── pages/
    │   │   ├── Home.jsx            # Landing page
    │   │   ├── ExistingRoutes.jsx  # Predefined route analysis
    │   │   ├── CreateRoute.jsx     # Custom route risk calculator
    │   │   └── About.jsx           # Project information
    │   └── components/
    │       ├── Navbar.jsx          # Navigation bar
    │       ├── MapView.jsx         # Leaflet map visualization
    │       ├── RiskPanel.jsx       # Risk score & driver display
    │       └── RouteSelector.jsx   # Port selection interface
    ├── index.html
    ├── package.json
    └── vite.config.js
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/` | API info |
| GET | `/ports` | List available ports |
| GET | `/routes` | Predefined routes with risk analysis |
| POST | `/calculate-risk` | Calculate risk for custom route |
| GET | `/risk-zones` | Storm, piracy, congestion zones |
| POST | `/anomaly-check` | Run anomaly detection on route |
| POST | `/explain-risk` | SHAP-like risk explanations |

## AI Models

### Isolation Forest — Anomaly Detection
Detects abnormal vessel behavior: speed deviations, course instability, AIS transmission gaps, and route deviations.

### Random Forest — Risk Prediction
Predicts voyage risk scores based on: weather severity, piracy proximity, traffic density, vessel age, cargo type, seasonal factors, route complexity, and port security.

### SHAP — Explainable AI
Generates transparent explanations showing which factors contribute most to each risk prediction and by how much.

## Risk Calculation

```
Voyage Risk = Ambient Ocean Risk + (
    0.35 × Weather Risk +
    0.30 × Piracy Risk +
    0.20 × Congestion Risk +
    0.15 × Incident Risk
)
```

## Datasets

| Dataset | Source | Description |
|---------|--------|-------------|
| AIS Vessel Data | [MarineCadastre](https://marinecadastre.gov/ais/) | Vessel position, speed, movement tracks |
| Weather Data | [NOAA](https://www.noaa.gov/) | Storm and ocean condition data |
| Maritime Incidents | [EM-DAT](https://www.emdat.be/) | Maritime accidents and disasters |
| Piracy Reports | ICC-IMB | Armed robbery and piracy incidents |
| Port Traffic | UNCTAD | Maritime trade statistics |

## Technology Stack

- **Frontend**: React 19 + Vite + React Router
- **Backend**: Python + FastAPI + Uvicorn
- **Mapping**: Leaflet.js + React-Leaflet + CARTO dark tiles
- **AI/ML**: Scikit-learn + NumPy + SHAP
- **Data**: Pandas + Geospatial Analysis

---

*Prototype demonstration — not a production system.*
