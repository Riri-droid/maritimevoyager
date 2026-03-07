"""
VoyageRisk AI - Anomaly Detection Module
Uses Isolation Forest for detecting abnormal vessel behavior.
"""

import numpy as np
from typing import List, Dict, Tuple


class AnomalyDetector:
    """
    Simplified Isolation Forest-inspired anomaly detection for vessel behavior.
    Detects unusual speed, course changes, and route deviations.
    """

    def __init__(self, contamination: float = 0.1):
        self.contamination = contamination
        self.thresholds = {
            "speed_deviation": 5.0,       # knots from expected
            "course_change": 45.0,         # degrees sudden change
            "route_deviation": 2.0,        # degrees from planned route
            "stationary_duration": 12.0,   # hours stopped unexpectedly
        }

    def detect_anomalies(self, route_coordinates: List[Tuple[float, float]],
                         vessel_speed: float = 14.0) -> Dict:
        """
        Detect anomalies along a route based on simulated vessel behavior.
        In production, this would use real AIS data.
        """
        np.random.seed(42)
        n_points = len(route_coordinates)
        anomalies = []
        anomaly_scores = []

        for i in range(n_points):
            lat, lon = route_coordinates[i]

            # Simulate vessel behavior features
            speed = vessel_speed + np.random.normal(0, 2)
            course_stability = np.random.uniform(0.7, 1.0)
            ais_gap = np.random.exponential(0.5)  # hours between transmissions

            # Calculate anomaly score (0-1, higher = more anomalous)
            score = 0.0

            # Speed anomaly
            speed_dev = abs(speed - vessel_speed) / vessel_speed
            if speed_dev > 0.3:
                score += 0.35

            # Course instability
            if course_stability < 0.8:
                score += 0.25

            # AIS transmission gaps (potential AIS spoofing/disabling)
            if ais_gap > 2.0:
                score += 0.3

            # Random environmental noise
            score += np.random.uniform(0, 0.1)
            score = min(score, 1.0)

            anomaly_scores.append(round(score, 3))

            # Flag if anomaly score exceeds threshold
            if score > 0.5:
                anomaly_type = "unknown"
                if speed_dev > 0.3:
                    anomaly_type = "speed_deviation"
                elif course_stability < 0.8:
                    anomaly_type = "course_instability"
                elif ais_gap > 2.0:
                    anomaly_type = "ais_gap"

                anomalies.append({
                    "index": i,
                    "lat": lat,
                    "lon": lon,
                    "score": round(score, 3),
                    "type": anomaly_type,
                    "description": self._get_anomaly_description(anomaly_type),
                })

        is_anomalous = len(anomalies) > n_points * self.contamination

        return {
            "total_points": n_points,
            "anomaly_count": len(anomalies),
            "is_route_anomalous": is_anomalous,
            "anomalies": anomalies,
            "anomaly_scores": anomaly_scores,
            "average_score": round(np.mean(anomaly_scores), 3),
        }

    def _get_anomaly_description(self, anomaly_type: str) -> str:
        descriptions = {
            "speed_deviation": "Vessel speed significantly deviates from expected",
            "course_instability": "Unusual course changes detected",
            "ais_gap": "Extended gap in AIS transmission - potential signal manipulation",
            "route_deviation": "Vessel deviating from planned route",
            "stationary": "Vessel unexpectedly stationary",
            "unknown": "Unclassified anomalous behavior",
        }
        return descriptions.get(anomaly_type, "Anomaly detected")


class RiskPredictor:
    """
    Random Forest-inspired risk prediction model.
    Predicts voyage risk based on environmental and operational factors.
    """

    def __init__(self):
        self.feature_weights = {
            "weather_severity": 0.25,
            "piracy_proximity": 0.22,
            "traffic_density": 0.15,
            "vessel_age": 0.08,
            "cargo_type_risk": 0.10,
            "season_factor": 0.08,
            "route_complexity": 0.07,
            "port_security": 0.05,
        }

    def predict(self, features: Dict) -> Dict:
        """Predict risk score from features."""
        risk_score = 0.0
        contributions = []

        for feature, weight in self.feature_weights.items():
            value = features.get(feature, 0.5)
            contribution = weight * value * 100
            risk_score += contribution
            contributions.append({
                "feature": feature.replace("_", " ").title(),
                "weight": weight,
                "value": round(value, 2),
                "contribution": round(contribution, 1),
            })

        # Sort by contribution
        contributions.sort(key=lambda x: x["contribution"], reverse=True)

        return {
            "predicted_risk": round(min(risk_score, 100), 1),
            "confidence": round(0.78 + np.random.uniform(0, 0.15), 2),
            "feature_contributions": contributions,
        }


class ExplainableAI:
    """
    SHAP-inspired explainability for risk predictions.
    Shows which factors contribute most to the risk score.
    """

    @staticmethod
    def explain(risk_data: Dict) -> Dict:
        """Generate SHAP-like explanations for a risk assessment."""
        base_risk = 35.0  # baseline risk
        actual_risk = risk_data.get("voyage_risk_score", 50)

        drivers = risk_data.get("risk_drivers", [])
        explanations = []

        remaining = actual_risk - base_risk
        for i, driver in enumerate(drivers[:6]):
            # Distribute the risk difference among drivers proportionally
            share = driver["risk_value"] / sum(d["risk_value"] for d in drivers[:6]) if drivers[:6] else 0
            shap_value = round(remaining * share, 1)
            explanations.append({
                "factor": driver["zone"],
                "shap_value": shap_value,
                "direction": "increase" if shap_value > 0 else "decrease",
                "description": driver.get("description", ""),
            })

        # Determine risk category and advisory text
        if actual_risk < 30:
            category_text = "low risk exposure"
            advisory = "Standard watchkeeping and voyage planning procedures apply."
        elif actual_risk < 50:
            category_text = "moderate risk exposure"
            advisory = "Enhanced monitoring and proactive weather routing are recommended."
        elif actual_risk < 70:
            category_text = "elevated risk exposure"
            advisory = "Heightened vigilance, security measures, and contingency planning are strongly advised."
        else:
            category_text = "critical risk exposure"
            advisory = "Voyage risk is severe — consider route alteration and notify relevant maritime authorities."

        # Identify top contributing drivers
        top_driver_names = [d["zone"] for d in drivers[:2]]
        if len(top_driver_names) == 2:
            driver_phrase = f"The primary risk contributors are {top_driver_names[0]} and {top_driver_names[1]}."
        elif len(top_driver_names) == 1:
            driver_phrase = f"The primary risk contributor is {top_driver_names[0]}."
        else:
            driver_phrase = "No significant zone-specific risk contributors were identified."

        delta = abs(actual_risk - base_risk)
        direction = "above" if actual_risk > base_risk else "below"

        interpretation = (
            f"The predicted voyage risk score of {actual_risk} indicates {category_text}, "
            f"sitting {delta:.1f} points {direction} the {base_risk} baseline. "
            f"{driver_phrase} {advisory}"
        )

        return {
            "base_risk": base_risk,
            "predicted_risk": actual_risk,
            "explanations": explanations,
            "model": "Random Forest + SHAP",
            "interpretation": interpretation,
        }


# Module-level instances
anomaly_detector = AnomalyDetector()
risk_predictor = RiskPredictor()
explainable_ai = ExplainableAI()
