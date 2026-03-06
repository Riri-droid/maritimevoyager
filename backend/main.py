"""
VoyageRisk AI - FastAPI Backend
Maritime Voyage Risk Intelligence API
"""

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional

from route_engine import generate_route, get_ports, get_predefined_routes
from risk_engine import calculate_voyage_risk, get_risk_zones
from anomaly_detection import anomaly_detector, risk_predictor, explainable_ai

app = FastAPI(
    title="VoyageRisk AI API",
    description="AI-Driven Maritime Voyage Risk Intelligence System",
    version="1.0.0",
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ─────────────────────────── Request Models ───────────────────────────

class RouteRequest(BaseModel):
    origin_port: str
    destination_port: str
    num_waypoints: Optional[int] = 50


# ─────────────────────────── API Endpoints ───────────────────────────

@app.get("/")
async def root():
    return {
        "name": "VoyageRisk AI API",
        "version": "1.0.0",
        "description": "AI-Driven Maritime Voyage Risk Intelligence",
        "endpoints": [
            "/ports", "/routes", "/calculate-risk",
            "/risk-zones", "/anomaly-check", "/explain-risk"
        ]
    }


@app.get("/ports")
async def list_ports():
    """Return available ports."""
    ports = get_ports()
    return {
        "ports": [
            {"name": name, **data}
            for name, data in ports.items()
        ]
    }


@app.get("/routes")
async def list_routes():
    """Return predefined maritime routes with risk analysis."""
    routes = get_predefined_routes()
    enriched_routes = []
    for route in routes:
        risk = calculate_voyage_risk(route["coordinates"])
        anomalies = anomaly_detector.detect_anomalies(route["coordinates"])
        explanation = explainable_ai.explain(risk)
        enriched_routes.append({
            **route,
            "risk": risk,
            "anomalies": anomalies,
            "explanation": explanation,
        })
    return {"routes": enriched_routes}


@app.post("/calculate-risk")
async def calculate_risk(request: RouteRequest):
    """Calculate voyage risk for a custom route."""
    try:
        route = generate_route(
            request.origin_port,
            request.destination_port,
            request.num_waypoints
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    risk = calculate_voyage_risk(route["coordinates"])
    anomalies = anomaly_detector.detect_anomalies(route["coordinates"])
    explanation = explainable_ai.explain(risk)

    # AI risk prediction with additional features
    prediction = risk_predictor.predict({
        "weather_severity": risk["average_risk"] / 100,
        "piracy_proximity": max((d["risk_value"] / 100 for d in risk["risk_drivers"]
                                if "piracy" in d.get("zone", "").lower() or "aden" in d.get("zone", "").lower()),
                               default=0.1),
        "traffic_density": max((d["risk_value"] / 100 for d in risk["risk_drivers"]
                               if "strait" in d.get("zone", "").lower() or "canal" in d.get("zone", "").lower()),
                              default=0.2),
        "vessel_age": 0.4,
        "cargo_type_risk": 0.5,
        "season_factor": 0.45,
        "route_complexity": min(len(route["coordinates"]) / 100, 1.0),
        "port_security": 0.3,
    })

    return {
        "route": route,
        "risk": risk,
        "anomalies": anomalies,
        "explanation": explanation,
        "ai_prediction": prediction,
    }


@app.get("/risk-zones")
async def list_risk_zones():
    """Return storm, piracy, and congestion zone data."""
    return get_risk_zones()


@app.post("/anomaly-check")
async def check_anomalies(request: RouteRequest):
    """Run anomaly detection on a route."""
    try:
        route = generate_route(
            request.origin_port,
            request.destination_port,
            request.num_waypoints
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    anomalies = anomaly_detector.detect_anomalies(route["coordinates"])
    return {
        "route": route,
        "anomalies": anomalies,
    }


@app.post("/explain-risk")
async def explain_risk(request: RouteRequest):
    """Get SHAP-like explainability for voyage risk."""
    try:
        route = generate_route(
            request.origin_port,
            request.destination_port,
            request.num_waypoints
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    risk = calculate_voyage_risk(route["coordinates"])
    explanation = explainable_ai.explain(risk)

    return {
        "route_summary": {
            "origin": request.origin_port,
            "destination": request.destination_port,
            "distance_nm": route["total_distance_nm"],
            "duration_days": route["estimated_duration_days"],
        },
        "risk_score": risk["voyage_risk_score"],
        "risk_category": risk["risk_category"],
        "explanation": explanation,
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000, reload=True)
