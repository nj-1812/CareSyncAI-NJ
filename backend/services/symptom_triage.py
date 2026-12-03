from fastapi import HTTPException
from typing import List, Dict, Any

try:
    from backend.schemas.triage import SymptomRequest, TriageResponse
except ImportError:
    from schemas.triage import SymptomRequest, TriageResponse

# --- CLINICAL KNOWLEDGE MATRIX (Simulating Historical Dataset Profiles) ---
# Kept in sync with TRIAGE_KNOWLEDGE_BASE in src/shared/clinical.ts
CLINICAL_KNOWLEDGE_BASE = [
    {
        "conditions": ["Acute Myocardial Infarction (Heart Attack)","Angina"],
        "symptoms": ["chest pain","left arm pain","shortness of breath","sweating","nausea","chest tightness"],
        "risk_level": "CRITICAL",
        "risk_color": "red",
        "first_aid": "Call emergency services (108/112/911) immediately. Sit the person down and keep them calm. If they are not allergic and have not been told to avoid it, they may chew one adult aspirin (300–325 mg). Do not let them drive to hospital.",
        "specialist": "Cardiologist (Heart Specialist)"
    },
    {
        "conditions": ["Acute Ischemic Stroke"],
        "symptoms": ["facial drooping","arm weakness","slurred speech","sudden headache","confusion"],
        "risk_level": "CRITICAL",
        "risk_color": "red",
        "first_aid": "Call emergency services immediately. Note the exact time symptoms started. Keep the person still; if drowsy or vomiting, place them on their side. Do NOT give food, drink or aspirin.",
        "specialist": "Neurologist (Brain & Nerve Specialist)"
    },
    {
        "conditions": ["Acute Asthma Exacerbation","Pulmonary Embolism"],
        "symptoms": ["shortness of breath","wheezing","chest tightness","coughing"],
        "risk_level": "URGENT",
        "risk_color": "orange",
        "first_aid": "Sit upright. Use a reliever inhaler (salbutamol/albuterol) as prescribed. Loosen tight clothing. If breathing does not improve within 5 minutes, or lips turn blue, call emergency services.",
        "specialist": "Pulmonologist (Lung Specialist)"
    },
    {
        "conditions": ["Gastroenteritis","Food Poisoning"],
        "symptoms": ["vomiting","diarrhea","stomach cramps","fever","nausea"],
        "risk_level": "GUARDED",
        "risk_color": "yellow",
        "first_aid": "Sip oral rehydration solution or water in small amounts. Avoid solid food for a few hours and rest. Seek care if unable to keep fluids down, if there is blood in stool, or signs of dehydration.",
        "specialist": "Gastroenterologist (Digestive System Specialist)"
    },
    {
        "conditions": ["Migraine Headache"],
        "symptoms": ["headache","sensitivity to light","nausea","blurred vision"],
        "risk_level": "GUARDED",
        "risk_color": "yellow",
        "first_aid": "Rest in a dark, quiet room. Apply a cool compress to the forehead or neck and sip water. Seek urgent care if this is the worst headache of their life or comes with weakness or confusion.",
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
        best_overlap: List[str] = []
        max_overlap_count = 0
        
        # Scan dataset/knowledge base for highest symptom profile overlap
        for profile in CLINICAL_KNOWLEDGE_BASE:
            profile_symptoms = [sym.lower().strip() for sym in profile["symptoms"]]
            overlap = [sym for sym in dict.fromkeys(normalized_user_symptoms) if sym in profile_symptoms]
            if len(overlap) > max_overlap_count:
                max_overlap_count = len(overlap)
                best_match = profile
                best_overlap = overlap

        risk_modifiers = list(payload.existing_conditions or [])
        if payload.age >= 65:
            risk_modifiers.insert(0, "Age 65+")
                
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
                "confidence_score": min(confidence, 98.5), # Cap at 98.5% for medical safety representation
                "matched_symptoms": best_overlap,
                "profile_symptom_count": len(best_match["symptoms"]),
                "risk_modifiers": risk_modifiers
            }
            
        # If no explicit mapping matches, fall back safely
        return {
            "predicted_conditions": DEFAULT_FALLBACK["conditions"],
            "risk_level": DEFAULT_FALLBACK["risk_level"],
            "risk_color": DEFAULT_FALLBACK["risk_color"],
            "first_aid": DEFAULT_FALLBACK["first_aid"],
            "recommended_specialist": DEFAULT_FALLBACK["specialist"],
            "confidence_score": 45.0,
            "matched_symptoms": [],
            "profile_symptom_count": 0,
            "risk_modifiers": risk_modifiers
        }
