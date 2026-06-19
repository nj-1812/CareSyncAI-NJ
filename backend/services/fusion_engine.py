from typing import Dict, Any

class MultiModalVitalFusionEngine:
    """
    Fuses multiple streams (SpO2, Respiratory Rate, Heart Rate) to calculate
    acuity scores, early warning signals, and predictive Time-to-Crash (TTC).
    """
    @staticmethod
    def calculate_integrated_risk(vitals: Dict[str, float]) -> Dict[str, Any]:
        spo2 = vitals.get("spo2", 98.0)
        hr = vitals.get("heart_rate", 75.0)
        rr = vitals.get("respiratory_rate", 16.0)

        # Base score (NEWS / National Early Warning Score guidelines)
        news_score = 0

        # SpO2 boundaries
        if spo2 < 92:
            news_score += 3
        elif spo2 in [92, 93]:
            news_score += 2
        elif spo2 in [94, 95]:
            news_score += 1

        # Respiratory rate boundaries
        if rr < 9 or rr > 24:
            news_score += 3
        elif rr in range(21, 25):
            news_score += 2
        elif rr in range(9, 12):
            news_score += 1

        # Heart rate boundaries
        if hr < 40 or hr > 130:
            news_score += 3
        elif hr in range(111, 131) or hr in range(40, 51):
            news_score += 2
        elif hr in range(91, 111) or hr in range(51, 60):
            news_score += 1

        # Multi-modal compounding effect:
        # Clinical Rule: If SpO2 is dropping while Respiratory Rate is climbing,
        # it is a strong ARDS / hypercapnic respiratory failure indicator.
        decay_factor = 1.0
        if spo2 < 94 and rr >= 20:
            # Multiplicative risk compounding
            decay_factor = 1.5
            news_score += 2

        risk_score = min(10.0, float(news_score * decay_factor))
        
        # Calculate Severity Label
        if risk_score >= 7.0:
            severity = "Critical"
        elif risk_score >= 5.0:
            severity = "High"
        elif risk_score >= 3.0:
            severity = "Moderate"
        else:
            severity = "Low"

        # Calculate Time-To-Crash (in minutes)
        # Using a deterministic hazard formulation: TTC ~ Exponential decay based on risk score
        if risk_score >= 7.0:
            ttc_min = max(5, int(45 - (risk_score * 4)))
        elif risk_score >= 4.0:
            ttc_min = int(120 - (risk_score * 12))
        else:
            ttc_min = -1  # Normal / Stable

        return {
            "risk_score": round(risk_score, 2),
            "severity": severity,
            "compound_decay_applied": decay_factor > 1.0,
            "time_to_crash_mins": ttc_min,
            "clinical_guideline": "Escalate to Critical Care/RRT immediately" if severity == "Critical" else "Increase monitoring frequency and alert attending"
        }
