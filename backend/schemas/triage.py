from pydantic import BaseModel, Field
from typing import List

class SymptomRequest(BaseModel):
    symptoms: List[str] = Field(..., description="List of symptoms entered by the user")
    age: int = Field(..., description="Age of the patient")
    existing_conditions: List[str] = Field(default_factory=list, description="Array of historical conditions")

class TriageResponse(BaseModel):
    predicted_conditions: List[str] = Field(..., description="Predicted medical condition candidates")
    risk_level: str = Field(..., description="Clinical severity category (CRITICAL, URGENT, GUARDED, STABLE)")
    risk_color: str = Field(..., description="Color visualization tag (red, orange, yellow, green)")
    first_aid: str = Field(..., description="Interim stabilization directives")
    recommended_specialist: str = Field(..., description="Specialized doctor recommendation")
    confidence_score: float = Field(..., description="Matching confidence score %")
    matched_symptoms: List[str] = Field(default_factory=list, description="Reported symptoms that matched the profile")
    profile_symptom_count: int = Field(0, description="Number of symptoms in the matched profile")
    risk_modifiers: List[str] = Field(default_factory=list, description="Age / comorbidity modifiers considered")
