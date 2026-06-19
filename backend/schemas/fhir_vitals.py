from pydantic import BaseModel, Field
from typing import List, Optional, Literal
from datetime import datetime

class Coding(BaseModel):
    system: str = "http://loinc.org"
    code: str
    display: str

class CodeableConcept(BaseModel):
    coding: List[Coding]
    text: str

class Reference(BaseModel):
    reference: str
    type: str = "Patient"
    display: Optional[str] = None

class Quantity(BaseModel):
    value: float
    unit: str
    system: str = "http://unitsofmeasure.org"
    code: str

class FHIRVitalObservation(BaseModel):
    resourceType: Literal["Observation"] = "Observation"
    id: str
    status: Literal["registered", "preliminary", "final", "amended"] = "final"
    category: List[CodeableConcept]
    code: CodeableConcept
    subject: Reference
    effectiveDateTime: datetime
    valueQuantity: Quantity
    device: Optional[Reference] = None
