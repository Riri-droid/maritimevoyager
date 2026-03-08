# VoyageRisk X

**AI-Driven Maritime Voyage Risk Intelligence**

An AI-driven platform that analyzes global shipping routes and predicts voyage risk using geospatial data, environmental conditions, and machine learning.

![VoyageRisk X](https://img.shields.io/badge/VoyageRisk-X-06b6d4?style=for-the-badge) ![React](https://img.shields.io/badge/React-19-61dafb?style=for-the-badge) ![FastAPI](https://img.shields.io/badge/FastAPI-0.104-009688?style=for-the-badge) ![Cesium](https://img.shields.io/badge/Cesium-1.139-6366f1?style=for-the-badge) ![Gemini](https://img.shields.io/badge/Gemini_AI-1.5_Flash-ea4335?style=for-the-badge)

---

## What It Does

Pick any two ports in the world. VoyageRisk X will:

1. **Generate the route** — ocean-safe waypoints that avoid land masses
2. **Score the risk** — weather, piracy, congestion, and cargo factors combined into one score
3. **Show it on a map** — 2D (Leaflet) or 3D (Cesium globe) with risk-coloured segments and zone overlays
4. **Compare alternatives** — fastest, safest, and balanced route options side by side
5. **Explain with AI** — a Gemini-powered chat assistant answers questions about the voyage

---

## Quick Start

### What You Need

- **Python 3.10+**
- **Node.js 18+**
- A **Gemini API key** (free from [Google AI Studio](https://aistudio.google.com/apikey)) — optional, the chatbot falls back to a rule-based engine without it

### 1. Start the Backend

```bash
cd backend
pip install -r requirements.txt
```

Create a `.env` file inside `backend/`:

```
GEMINI_API_KEY=your_key_here
```

Then run:

```bash
python main.py
```

The API starts at **http://localhost:8001**.

### 2. Start the Frontend

```bash
cd frontend
npm install
npm run dev
```

The app opens at **http://localhost:5173** (or the next free port).

### 3. Use It

1. Open the app in your browser
2. Select an origin and destination port
3. Click **Analyze Route**
4. Explore the map (toggle 2D/3D), risk panel, route comparison, and heatmap layers
5. Click the **AI Assistant** button (bottom-right) to ask questions about the voyage

---

## Features at a Glance

| Feature | What It Does |
|---------|-------------|
| **Risk Scoring** | Weighted score from weather, piracy, congestion, cargo, and route complexity |
| **3D Globe** | Cesium-based globe with risk zones, route lines, and heatmap overlay |
| **2D Map** | Leaflet map with satellite tiles, animated vessel marker, and heat layer |
| **Route Comparison** | Fastest / Safest / Balanced routes with side-by-side metrics |
| **AI Chat** | Gemini 1.5 Flash answers questions about the voyage risk in context |
| **Anomaly Detection** | Isolation Forest flags abnormal vessel behaviour |
| **Risk Prediction** | Random Forest predicts voyage risk from multi-dimensional features |
| **SHAP Explanations** | Shows which factors drive the risk score and by how much |
| **Mitigation Strategies** | Actionable recommendations per risk driver |

---

## Project Structure

```
├── backend/
│   ├── main.py                 # FastAPI app — all endpoints + Gemini AI chat
│   ├── route_engine.py         # Ocean route generation (land-avoiding waypoints)
│   ├── route_optimizer.py      # Multi-route comparison (fastest/safest/balanced)
│   ├── risk_engine.py          # Risk zone evaluation & scoring
│   ├── anomaly_detection.py    # Isolation Forest, Random Forest, SHAP
│   ├── ocean_grid.py           # Ocean grid & land-avoidance utilities
│   ├── requirements.txt
│   ├── .env                    # GEMINI_API_KEY (create this yourself)
│   └── data/
│       ├── ais_data.csv        # Sample AIS vessel movement data
│       ├── weather_data.csv    # Marine weather conditions
│       └── piracy_data.csv     # Piracy incident reports
│
└── frontend/
    ├── src/
    │   ├── pages/
    │   │   ├── CreateRoute.jsx     # Main page — port selection, analysis, AI chat
    │   │   └── About.jsx           # Project info
    │   └── components/
    │       ├── MapView.jsx         # 2D/3D toggle container
    │       ├── Map3D.jsx           # Cesium 3D globe
    │       ├── RiskHeatmapLayer.jsx# Leaflet heat layer
    │       ├── RiskPanel.jsx       # Risk score breakdown + mitigation
    │       ├── RouteSelector.jsx   # Port dropdown interface
    │       ├── AIChatAssistant.jsx # Gemini-powered floating chat panel
    │       └── Navbar.jsx          # Top navigation
    ├── vite.config.js              # Vite + Cesium plugin config
    └── package.json
```

---

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/` | API status |
| `GET` | `/ports` | List of available ports |
| `POST` | `/calculate-risk` | Analyze a route between two ports |
| `GET` | `/risk-zones` | Storm, piracy, and congestion zone data |
| `GET` | `/api/risk-heatmap` | Heatmap point data for the map |
| `POST` | `/api/ai-maritime-assistant` | AI chat — send a question, get a contextual answer |

---

## How Risk Is Calculated

```
Voyage Risk Score = Base Ocean Risk + Weighted Factors

Factors:
  0.35 × Weather Severity    (cyclones, storms, wave height)
  0.30 × Piracy Proximity    (distance to known piracy zones)
  0.20 × Congestion Level    (traffic density at chokepoints)
  0.15 × Cargo & Complexity  (cargo type, route length, waypoints)
```

The score is on a **0–100 scale**:
- 🟢 **0–30** Low risk
- 🟡 **30–60** Medium risk
- 🔴 **60–100** High risk

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| **Frontend** | React 19, Vite, React Router 7 |
| **3D Globe** | CesiumJS 1.139 (via vite-plugin-cesium) |
| **2D Map** | Leaflet + React-Leaflet + leaflet.heat |
| **Backend** | Python 3.11, FastAPI, Uvicorn |
| **AI Chat** | Google Gemini 1.5 Flash (with rule-based fallback) |
| **ML Models** | Scikit-learn (Isolation Forest, Random Forest), SHAP |
| **Data** | Pandas, NumPy, GeoPandas, Shapely |

---

## Team

Built for a hackathon by the maritime intelligence crew.
