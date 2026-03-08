"""
VoyageRisk X - FastAPI Backend
Maritime Voyage Risk Intelligence API
"""

from dotenv import load_dotenv
import pathlib
load_dotenv(dotenv_path=pathlib.Path(__file__).parent / '.env')  # explicit path so cwd doesn't matter

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional

from route_engine import generate_route, get_ports, get_predefined_routes, generate_alternative_routes
from risk_engine import (
    calculate_voyage_risk, calculate_route_metrics, get_risk_zones, generate_risk_heatmap,
    STORM_ZONES, PIRACY_ZONES, CONGESTION_ZONES, INCIDENT_ZONES, MITIGATION_STRATEGIES,
)
from anomaly_detection import anomaly_detector, risk_predictor, explainable_ai
from route_optimizer import generate_fastest_route, generate_safest_route, generate_balanced_route

app = FastAPI(
    title="VoyageRisk X API",
    description="AI-Driven Maritime Voyage Risk Intelligence System",
    version="1.0.0",
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,   # must be False when allow_origins=["*"] — browsers reject the combination
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def _build_ocean_grid():
    """Pre-build the ocean navigation grid so the first request is fast."""
    try:
        from ocean_grid import build_grid
        build_grid()
    except Exception as exc:
        import logging
        logging.getLogger(__name__).warning("Ocean grid build skipped: %s", exc)


# ─────────────────────────── Request Models ───────────────────────────

class RouteRequest(BaseModel):
    origin_port: str
    destination_port: str
    num_waypoints: Optional[int] = 50


# ─────────────────────────── API Endpoints ───────────────────────────

@app.get("/")
async def root():
    return {
        "name": "VoyageRisk X API",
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
    prediction_features = {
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
    }
    prediction = risk_predictor.predict(prediction_features)

    # ── Alternative routes + metrics ──
    try:
        alt_coords = generate_alternative_routes(
            request.origin_port, request.destination_port, request.num_waypoints
        )
    except Exception:
        alt_coords = {"fastest": route["coordinates"], "safest": route["coordinates"], "balanced": route["coordinates"]}

    alt_routes = {}
    alt_metrics = {}
    for rtype, coords in alt_coords.items():
        r_risk = calculate_voyage_risk(coords)
        m = calculate_route_metrics(coords)
        alt_routes[rtype] = {
            "coordinates": coords,
            "risk": r_risk,
        }
        alt_metrics[rtype] = m

    return {
        "route": route,
        "risk": risk,
        "anomalies": anomalies,
        "explanation": explanation,
        "ai_prediction": prediction,
        "risk_breakdown": risk.get("risk_breakdown", {}),
        "equation_steps": risk.get("equation_steps", {}),
        "routes": alt_routes,
        "metrics": alt_metrics,
    }


@app.post("/calculate-optimized-routes")
async def calculate_optimized_routes(request: RouteRequest):
    """Generate fastest, safest, and balanced route alternatives with risk analysis."""
    try:
        fastest = generate_fastest_route(request.origin_port, request.destination_port)
        safest = generate_safest_route(request.origin_port, request.destination_port)
        balanced = generate_balanced_route(request.origin_port, request.destination_port)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    routes = []
    for route_data in [fastest, safest, balanced]:
        risk = calculate_voyage_risk(route_data["coordinates"])
        routes.append({
            "type": route_data["type"],
            "coordinates": route_data["coordinates"],
            "distance": route_data["distance"],
            "risk_score": risk["voyage_risk_score"],
        })

    return {"routes": routes}


@app.get("/risk-zones")
async def list_risk_zones():
    """Return storm, piracy, and congestion zone data."""
    return get_risk_zones()


@app.get("/api/risk-heatmap")
async def risk_heatmap():
    """Return spatial risk heatmap points for kernel-density visualisation."""
    points = generate_risk_heatmap()
    return {"points": points}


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


# ─────────────────── AI Maritime Assistant ───────────────────

class ChatRequest(BaseModel):
    user_message: str
    voyage_context: Optional[dict] = None


# Pre-build a knowledge base from the zone definitions so the assistant
# can answer questions without an external LLM dependency.

_ZONE_KB: dict[str, str] = {}
for _z in STORM_ZONES + PIRACY_ZONES + CONGESTION_ZONES + INCIDENT_ZONES:
    _ZONE_KB[_z["name"].lower()] = _z["description"]


def _build_assistant_response(message: str, ctx: Optional[dict]) -> str:
    """Deterministic, context-aware maritime assistant response engine.

    Analyses the user question against the voyage context and the built-in
    maritime risk knowledge base.  No external LLM is required.
    """

    msg = message.lower().strip()

    # ── No voyage context loaded ──
    if ctx is None or not ctx:
        return (
            "Please generate a voyage analysis first so I can assist with route risk explanations. "
            "Select an origin and destination port above, then click **Analyze Voyage Risk**."
        )

    origin = ctx.get("origin", "Unknown")
    destination = ctx.get("destination", "Unknown")
    risk_score = ctx.get("risk_score", 0)
    drivers = ctx.get("key_risk_drivers", [])
    factors = ctx.get("risk_factors", {})
    fastest_risk = ctx.get("fastest_route_risk")
    safest_risk = ctx.get("safest_route_risk")
    balanced_risk = ctx.get("balanced_route_risk")
    distance = ctx.get("distance_nm", "N/A")
    duration = ctx.get("duration_days", "N/A")
    waypoints = ctx.get("waypoints", "N/A")

    def _risk_level(score):
        if score < 25:
            return "Low"
        if score < 45:
            return "Moderate"
        if score < 65:
            return "High"
        return "Critical"

    def _factor_bar(name, value):
        filled = round(value / 5)
        return f"  • **{name}**: {value:.1f}/100 {'█' * filled}{'░' * (20 - filled)}"

    # ── Risk score / calculation explanation ──
    if any(k in msg for k in ["risk score", "how was the risk", "calculated", "how is the risk", "explain the risk score", "calculation"]):
        lines = [
            f"## Risk Score Breakdown — {origin} → {destination}\n",
            f"The voyage risk score is **{risk_score:.1f} / 100** ({_risk_level(risk_score)} risk).\n",
            "The score is computed via a **weighted multi-factor model** that evaluates every waypoint along the route:\n",
        ]
        if factors:
            lines.append("| Factor | Score | Weight |")
            lines.append("|--------|-------|--------|")
            weight_map = {
                "traffic_density": 0.25,
                "piracy_proximity": 0.20,
                "weather_severity": 0.20,
                "cargo_risk": 0.20,
                "route_complexity": 0.15,
            }
            for fname, fval in factors.items():
                w = weight_map.get(fname, 0.15)
                lines.append(f"| {fname.replace('_', ' ').title()} | {fval:.1f} | {w:.0%} |")
            lines.append("")
        lines.append("The final score = Σ (factor_score × weight), normalised to a 0–100 scale.")
        return "\n".join(lines)

    # ── Why risky / risk drivers ──
    if any(k in msg for k in ["why is this", "why risky", "what factors", "risk drivers", "what increased", "what makes this"]):
        lines = [f"## Key Risk Drivers — {origin} → {destination}\n"]
        if drivers:
            for d in drivers:
                desc = _ZONE_KB.get(d.lower(), "")
                lines.append(f"**{d}**")
                if desc:
                    lines.append(f"{desc}\n")
        else:
            lines.append("No major risk zones were detected along this route.")
        if factors:
            lines.append("\n### Factor Scores\n")
            for fname, fval in sorted(factors.items(), key=lambda x: -x[1]):
                lines.append(_factor_bar(fname.replace("_", " ").title(), fval))
        return "\n".join(lines)

    # ── Safest / which route ──
    if any(k in msg for k in ["safest", "which route", "recommend", "safer", "best route"]):
        lines = [f"## Route Comparison — {origin} → {destination}\n"]
        if fastest_risk is not None and safest_risk is not None and balanced_risk is not None:
            best_type = min(
                [("Fastest", fastest_risk), ("Safest", safest_risk), ("Balanced", balanced_risk)],
                key=lambda x: x[1],
            )
            lines.append("| Route | Risk Score | Level |")
            lines.append("|-------|-----------|-------|")
            for rname, rscore in [("Fastest", fastest_risk), ("Safest", safest_risk), ("Balanced", balanced_risk)]:
                marker = " ✅" if rname == best_type[0] else ""
                lines.append(f"| {rname} | {rscore:.1f} | {_risk_level(rscore)}{marker} |")
            lines.append(f"\nThe **{best_type[0]}** route offers the lowest risk score ({best_type[1]:.1f}).")
            lines.append("\nIf minimising risk is the priority, the safest route reduces exposure to piracy-prone corridors and congested shipping lanes, though it may increase travel distance slightly.")
        else:
            lines.append("Enable **Compare Routes** mode to see risk scores across Fastest, Safest, and Balanced routes.")
        return "\n".join(lines)

    # ── Mitigation / reduce risk ──
    if any(k in msg for k in ["mitigat", "reduce risk", "reduce the risk", "how can", "how to lower", "improve safety", "make safer", "can this route be made safer"]):
        lines = [f"## Mitigation Strategies — {origin} → {destination}\n"]
        used = set()
        if drivers:
            for d in drivers:
                from risk_engine import _ZONE_TO_FACTOR
                factor = _ZONE_TO_FACTOR.get(d, "route_complexity")
                strats = MITIGATION_STRATEGIES.get(factor, [])
                if factor not in used:
                    used.add(factor)
                    lines.append(f"### {factor.replace('_', ' ').title()}\n")
                    for s in strats:
                        lines.append(f"  • {s}")
                    lines.append("")
        if not used:
            for factor, strats in MITIGATION_STRATEGIES.items():
                lines.append(f"### {factor.replace('_', ' ').title()}\n")
                for s in strats:
                    lines.append(f"  • {s}")
                lines.append("")
        return "\n".join(lines)

    # ── Specific zone question (Suez, Singapore, Aden, etc.) ──
    for zone_name, desc in _ZONE_KB.items():
        if zone_name.split()[0].lower() in msg or (len(zone_name.split()) > 1 and zone_name.split()[-1].lower() in msg):
            return f"## {zone_name.title()}\n\n{desc}"

    # ── Piracy specific ──
    if "piracy" in msg or "pirate" in msg:
        lines = ["## Piracy Risk Information\n"]
        for d in drivers:
            if _ZONE_KB.get(d.lower()):
                lines.append(f"**{d}** — {_ZONE_KB[d.lower()]}\n")
        lines.append("### Anti-Piracy Measures\n")
        for s in MITIGATION_STRATEGIES.get("piracy_risk", []):
            lines.append(f"  • {s}")
        return "\n".join(lines)

    # ── Weather ──
    if any(k in msg for k in ["weather", "storm", "cyclone", "monsoon", "typhoon"]):
        lines = ["## Weather Risk Information\n"]
        for d in drivers:
            if _ZONE_KB.get(d.lower()):
                lines.append(f"**{d}** — {_ZONE_KB[d.lower()]}\n")
        lines.append("### Weather Mitigation\n")
        for s in MITIGATION_STRATEGIES.get("weather_severity", []):
            lines.append(f"  • {s}")
        return "\n".join(lines)

    # ── Voyage summary ──
    if any(k in msg for k in ["voyage", "summary", "overview", "tell me about", "route info", "route details"]):
        lines = [
            f"## Voyage Summary\n",
            f"  • **Origin:** {origin}",
            f"  • **Destination:** {destination}",
            f"  • **Distance:** {distance} NM",
            f"  • **Duration:** {duration} days",
            f"  • **Waypoints:** {waypoints}",
            f"  • **Risk Score:** {risk_score:.1f} ({_risk_level(risk_score)})\n",
        ]
        if drivers:
            lines.append("**Key Risk Drivers:**")
            for d in drivers:
                lines.append(f"  • {d}")
        return "\n".join(lines)

    # ── Insurance / insurer questions ──
    if any(k in msg for k in ["insurance", "insurer", "premium", "underwriting", "coverage"]):
        lines = [
            f"## Insurance Risk Assessment — {origin} → {destination}\n",
            f"The current voyage risk score of **{risk_score:.1f}** classifies this as **{_risk_level(risk_score)}** risk.\n",
            "### Impact on Insurance Decisions\n",
        ]
        if risk_score >= 65:
            lines.append("  • This voyage falls into the **high / critical risk** bracket and would likely attract **additional war-risk or enhanced-risk premiums**.")
            lines.append("  • Insurers may require **voyage-specific conditions**: enhanced security measures, convoy transit, or restricted geographical limits.")
        elif risk_score >= 45:
            lines.append("  • Moderate risk voyages typically fall within standard hull & machinery policy terms but may attract a **Named Perils** endorsement for piracy or weather.")
            lines.append("  • Underwriters will examine the specific risk drivers to determine if additional conditions are warranted.")
        else:
            lines.append("  • At this risk level the voyage is within **normal insurable parameters** for most marine hull and cargo policies.")
            lines.append("  • No additional risk premiums are typically required.")
        if drivers:
            lines.append("\n### Key Underwriting Considerations\n")
            for d in drivers:
                lines.append(f"  • **{d}** — {_ZONE_KB.get(d.lower(), 'Monitor closely')}")
        return "\n".join(lines)

    # ── Default: general contextual response ──
    lines = [
        f"## Current Voyage — {origin} → {destination}\n",
        f"Risk Score: **{risk_score:.1f}** ({_risk_level(risk_score)})\n",
        "I can help you with:\n",
        "  • **Explain the risk score** — how the score was calculated",
        "  • **Why is this route risky?** — key risk drivers",
        "  • **Which route is safest?** — route comparison",
        "  • **How can we reduce risk?** — mitigation strategies",
        "  • **Insurance impact** — how risk affects premiums",
        "  • **Weather / piracy details** — zone-specific information\n",
        "Ask me any of these questions, or type a specific query about your voyage.",
    ]
    return "\n".join(lines)


def _build_gemini_system_prompt(ctx: Optional[dict]) -> str:
    """Construct a system prompt that gives Gemini full voyage context."""
    base = (
        "You are VoyageRisk X Maritime Assistant, an expert AI for maritime voyage risk analysis. "
        "You help users understand voyage risk scores, risk drivers, mitigation strategies, "
        "route comparisons, and insurance implications. "
        "Be concise, professional, and data-driven. "
        "Use markdown with ## headings, **bold**, and bullet points for clarity. "
        "Never make up data — only refer to the voyage context provided."
    )
    if not ctx:
        return base + "\n\nNo voyage has been analysed yet. Ask the user to generate one first."

    ctx_block = f"""
Current voyage context:
- Origin: {ctx.get('origin')}
- Destination: {ctx.get('destination')}
- Distance: {ctx.get('distance_nm')} NM
- Duration: {ctx.get('duration_days')} days
- Waypoints: {ctx.get('waypoints')}
- Risk Score: {ctx.get('risk_score')} / 100
- Key Risk Drivers: {', '.join(ctx.get('key_risk_drivers') or []) or 'None'}
- Risk Factors: {ctx.get('risk_factors')}
- Fastest Route Risk: {ctx.get('fastest_route_risk')}
- Safest Route Risk: {ctx.get('safest_route_risk')}
- Balanced Route Risk: {ctx.get('balanced_route_risk')}
"""
    return base + ctx_block


async def _gemini_response(message: str, ctx: Optional[dict]) -> str:
    """Call Gemini API with voyage context. Returns None if unavailable."""
    import os, asyncio, logging
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        return None

    def _call_gemini():
        """Synchronous Gemini call — must run in a thread to avoid blocking the event loop."""
        import google.generativeai as genai
        genai.configure(api_key=api_key)
        model = genai.GenerativeModel(
            model_name="gemini-1.5-flash",
            system_instruction=_build_gemini_system_prompt(ctx),
        )
        result = model.generate_content(message)
        return result.text

    try:
        # Run in a thread pool so the async event loop is never blocked
        text = await asyncio.to_thread(_call_gemini)
        return text
    except Exception as exc:
        logging.getLogger(__name__).warning("Gemini API error: %s", exc)
        return None


@app.post("/api/ai-maritime-assistant")
async def ai_maritime_assistant(req: ChatRequest):
    """Context-aware maritime risk intelligence assistant (Gemini with rule-based fallback)."""
    if not req.user_message or not req.user_message.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty.")

    # Try Gemini first; fall back to the deterministic engine if unavailable
    response = await _gemini_response(req.user_message, req.voyage_context)
    if response is None:
        response = _build_assistant_response(req.user_message, req.voyage_context)

    return {"response": response}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001)
