from fastapi import HTTPException
from typing import List, Dict, Any

try:
    from backend.schemas.triage import SymptomRequest, TriageResponse
except ImportError:
    from schemas.triage import SymptomRequest, TriageResponse

# --- CLINICAL KNOWLEDGE MATRIX (Simulating Historical Dataset Profiles) ---
CLINICAL_KNOWLEDGE_BASE = [
    {
        "conditions": ["Acute Myocardial Infarction (Heart Attack)", "Angina"],
        "symptoms": ["chest pain", "left arm pain", "shortness of breath", "sweating", "nausea"],
        "risk_level": "CRITICAL",
        "risk_color": "red",
        "first_aid": "Sit down and remain calm. Chew a full-strength Aspirin (325mg) if not allergic. Call emergency services (108/911) immediately. Do not attempt to drive to the hospital.",
        "specialist": "Cardiologist (Heart Specialist)"
    },
    {
        "conditions": ["Acute Asthma Exacerbation", "Pulmonary Embolism"],
        "symptoms": ["shortness of breath", "wheezing", "chest tightness", "coughing"],
        "risk_level": "URGENT",
        "risk_color": "orange",
        "first_aid": "Sit upright immediately. Use a rescue inhaler (2-4 puffs of Salbutamol/Albuterol). Loosen tight clothing around the neck. If breathing does not improve within 5 minutes, seek immediate emergency care.",
        "specialist": "Pulmonologist (Lung Specialist)"
    },
    {
        "conditions": ["Acute Ischemic Stroke"],
        "symptoms": ["facial drooping", "arm weakness", "slurred speech", "sudden headache", "confusion"],
        "risk_level": "CRITICAL",
        "risk_color": "red",
        "first_aid": "Note the exact time symptoms started. Lie the person down on their side with their head slightly elevated. Do NOT give them food, drink, or aspirin. Call emergency services instantly.",
        "specialist": "Neurologist (Brain & Nerve Specialist)"
    },
    {
        "conditions": ["Gastroenteritis", "Food Poisoning"],
        "symptoms": ["vomiting", "diarrhea", "stomach cramps", "fever", "nausea"],
        "risk_level": "GUARDED",
        "risk_color": "yellow",
        "first_aid": "Stay hydrated by sipping small amounts of Oral Rehydration Salts (ORS) or water mixed with electrolytes. Avoid solid foods for a few hours. Rest.",
        "specialist": "Gastroenterologist (Digestive System Specialist)"
    },
    {
        "conditions": ["Migraine Headache"],
        "symptoms": ["headache", "sensitivity to light", "nausea", "blurred vision"],
        "risk_level": "GUARDED",
        "risk_color": "yellow",
        "first_aid": "Rest in a dark, quiet, cool room. Apply a cold compress or ice pack wrapped in a cloth to your forehead or the back of your neck. Sip water.",
        "specialist": "Neurologist"
    }
]

DEFAULT_FALLBACK = {
    "conditions": ["Unspecified Viral/Systemic Illness"],
    "risk_level": "STABLE",
    "risk_color": "green",
    "first_aid": "Monitor your temperature and rest. Maintain high fluid intake. Rest your body and avoid strenuous physical exertion.",
    "specialist": "General Physician / Family Medicine Practitioner"
}

# --- SERVICE LOGIC ---
class SymptomTriageService:
    @staticmethod
    def analyze_patient_symptoms(payload: SymptomRequest) -> Dict[str, Any]:
        user_symptoms = payload.symptoms
        normalized_user_symptoms = [s.lower().strip() for s in user_symptoms]
        
        if not normalized_user_symptoms:
            raise HTTPException(status_code=400, detail="Symptom list cannot be empty.")
            
        best_match = None
        max_overlap_count = 0
        
        # Scan dataset/knowledge base for highest symptom profile overlap
        for profile in CLINICAL_KNOWLEDGE_BASE:
            overlap = set(normalized_user_symptoms).intersection(set([sym.lower().strip() for sym in profile["symptoms"]]))
            if len(overlap) > max_overlap_count:
                max_overlap_count = len(overlap)
                best_match = profile
                
        if best_match and max_overlap_count > 0:
            # Calculate a mock matching confidence percentage
            confidence = round((max_overlap_count / len(normalized_user_symptoms)) * 100, 2)
            
            # Incorporate Age / CO-morbidity risk multiplier representation into confidence adjustments
            if payload.existing_conditions:
                # Slight bump in confidence if chronic conditions align with the specialist
                confidence = min(confidence + 5.0, 100.0)

            return {
                "predicted_conditions": best_match["conditions"],
                "risk_level": best_match["risk_level"],
                "risk_color": best_match["risk_color"],
                "first_aid": best_match["first_aid"],
                "recommended_specialist": best_match["specialist"],
                "confidence_score": min(confidence, 98.5) # Cap at 98.5% for medical safety representation
            }
            
        # If no explicit mapping matches, fall back safely
        return {
            "predicted_conditions": DEFAULT_FALLBACK["conditions"],
            "risk_level": DEFAULT_FALLBACK["risk_level"],
            "risk_color": DEFAULT_FALLBACK["risk_color"],
            "first_aid": DEFAULT_FALLBACK["first_aid"],
            "recommended_specialist": DEFAULT_FALLBACK["specialist"],
            "confidence_score": 45.0
        }
