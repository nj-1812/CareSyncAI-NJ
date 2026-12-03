import asyncio
import datetime
import json
import os
import random
import time
from typing import Dict, List, Optional
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Depends, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
import requests
from sqlalchemy.orm import Session

try:
    from backend.schemas.fhir_vitals import FHIRVitalObservation
    from backend.services.noise_clean_filter import NoiseCleanFilter
    from backend.services.fusion_engine import MultiModalVitalFusionEngine
    from backend.schemas.triage import SymptomRequest, TriageResponse
    from backend.services.symptom_triage import SymptomTriageService
    from backend.database import engine, get_db, SessionLocal, Base
    from backend import models, repository
except ImportError:
    from schemas.fhir_vitals import FHIRVitalObservation
    from services.noise_clean_filter import NoiseCleanFilter
    from services.fusion_engine import MultiModalVitalFusionEngine
    from schemas.triage import SymptomRequest, TriageResponse
    from services.symptom_triage import SymptomTriageService
    from database import engine, get_db, SessionLocal, Base
    import models, repository

app = FastAPI(title="CareSync AI - Backend Realtime Processor")

# Enable CORS for frontend connection
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_headers=["*"],
    allow_methods=["*"],
)

# Initialize database schemas and seed default entries on startup
@app.on_event("startup")
def startup_event():
    print("[SQL] Automatically building schemas in PostgreSQL...")
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        repository.seed_database_if_empty(db)
    except Exception as e:
        print(f"[SQL] Database seed or connection failed: {e}")
    finally:
        db.close()

# Pydantic Schemas for new CRUD endpoints
class PatientCreate(BaseModel):
    id: str = Field(..., description="Unique Patient ID (e.g., PT-001)")
    name: str = Field(..., description="Full Name")
    age: Optional[int] = None
    ward: str = "General"
    admission_reason: Optional[str] = None
    trend: str = "stable"
    disease: Optional[str] = None
    fever: Optional[str] = "No"
    cough: Optional[str] = "No"
    fatigue: Optional[str] = "No"
    difficulty_breathing: Optional[str] = "No"
    gender: Optional[str] = None
    cholesterol_level: Optional[str] = "Normal"
    outcome: Optional[str] = "Positive"

class VitalCreate(BaseModel):
    spo2: float
    heart_rate: float
    respiratory_rate: float
    systolic: float = 120.0
    diastolic: float = 80.0
    temperature: float = 37.0

class AlertCreate(BaseModel):
    id: str
    vital_name: str
    value: str
    severity: str = "warning"
    is_artifact: bool = False
    artifact_analysis: Optional[dict] = None

class NurseNoteCreate(BaseModel):
    note_text: str
    author: str = "Staff Nurse"

class ShiftReportSave(BaseModel):
    report_text: str
    bullets: List[str]
    timestamp: Optional[str] = None

class HandoverPatient(BaseModel):
    id: str
    name: str
    age: int
    ward: str = "General"
    admissionReason: str = ""
    trend: str = "stable"
    vitals: dict

class HandoverRequest(BaseModel):
    # Current frontend shape: { patient: {...}, drillMode }
    patient: Optional[HandoverPatient] = None
    drillMode: bool = False
    # Legacy flat shape (still accepted)
    patientId: Optional[str] = None
    name: Optional[str] = None
    age: Optional[int] = None
    vitals: Optional[dict] = None
    admissionReason: Optional[str] = None

# Stateful Clinical filters
noise_filter = NoiseCleanFilter()

# Standard APIs

@app.post("/api/triage/analyze", response_model=TriageResponse)
def analyze_symptoms(request: SymptomRequest):
    """
    Exposes CareSync symptom matching heuristics and clinical severity metrics
    """
    return SymptomTriageService.analyze_patient_symptoms(request)


@app.get("/patients")
def get_patients_endpoint(db: Session = Depends(get_db)):
    """
    Returns patient systems mapping for backwards-compatibility with frontend.
    """
    patients_list = repository.get_patients(db)
    result = {}
    for p in patients_list:
        v_hist = repository.get_patient_vital_history(db, p.id, limit=30)
        
        # Compile lists
        spo2_list = [v.spo2 for v in v_hist] if v_hist else [97.0, 97.0, 97.0]
        hr_list = [v.heart_rate for v in v_hist] if v_hist else [72.0, 72.0, 72.0]
        rr_list = [v.respiratory_rate for v in v_hist] if v_hist else [16.0, 16.0, 16.0]
        
        latest_v = v_hist[-1] if v_hist else None
        
        bed_id = f"BED-{p.id.split('-')[-1]}" if '-' in p.id else f"BED-{p.id}"
        result[bed_id] = {
            "id": p.id,
            "name": p.name,
            "history": {
                "spo2": spo2_list,
                "heart_rate": hr_list,
                "respiratory_rate": rr_list
            },
            "vitals": {
                "spo2": latest_v.spo2 if latest_v else 97.0,
                "heart_rate": latest_v.heart_rate if latest_v else 72.0,
                "respiratory_rate": latest_v.respiratory_rate if latest_v else 16.0
            }
        }
    return result

# Core CRUD / RESTful endpoints

@app.get("/api/patients")
def api_list_patients(db: Session = Depends(get_db)):
    """
    Lists all patients in the ward.
    """
    return repository.get_patients(db)

@app.get("/api/patients/{patient_id}")
def api_get_patient(patient_id: str, db: Session = Depends(get_db)):
    """
    Fetches details of a single patient.
    """
    p = repository.get_patient_by_id(db, patient_id)
    if not p:
        raise HTTPException(status_code=404, detail="Patient not found.")
    return p

@app.post("/api/patients")
def api_create_patient(payload: PatientCreate, db: Session = Depends(get_db)):
    """
    Registers a new patient.
    """
    existing = repository.get_patient_by_id(db, payload.id)
    if existing:
        raise HTTPException(status_code=400, detail="Patient ID already matches existing record.")
    return repository.create_patient(db, payload.dict())

@app.get("/api/patients/{patient_id}/vitals")
def api_get_vitals(patient_id: str, limit: int = 50, db: Session = Depends(get_db)):
    """
    Fetches the historical vitals series for a patient.
    """
    return repository.get_patient_vital_history(db, patient_id, limit=limit)

@app.post("/api/patients/{patient_id}/vitals")
def api_post_vital(patient_id: str, payload: VitalCreate, db: Session = Depends(get_db)):
    """
    Adds a new vital entry.
    """
    p = repository.get_patient_by_id(db, patient_id)
    if not p:
        raise HTTPException(status_code=404, detail="Patient not found.")
    
    vital_data = payload.dict()
    vital_data["patient_id"] = patient_id
    vital_entry = repository.add_vital_reading(db, vital_data)
    return vital_entry

@app.get("/api/alerts")
def api_list_alerts(limit: int = 50, db: Session = Depends(get_db)):
    """
    Lists all historical alerts.
    """
    return repository.get_alerts(db, limit=limit)

@app.post("/api/alerts")
def api_create_alert(patient_id: str, payload: AlertCreate, db: Session = Depends(get_db)):
    """
    Logs a new alert.
    """
    p = repository.get_patient_by_id(db, patient_id)
    if not p:
        raise HTTPException(status_code=404, detail="Patient not found.")
    
    alert_dict = payload.dict()
    alert_dict["patient_id"] = patient_id
    alert_dict["patient_name"] = p.name
    alert_dict["ward"] = p.ward
    alert_dict["timestamp"] = datetime.datetime.utcnow()
    alert_dict["timestamp_str"] = datetime.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ")
    
    return repository.log_alert(db, alert_dict)

@app.get("/api/patients/{patient_id}/notes")
def api_get_notes(patient_id: str, db: Session = Depends(get_db)):
    """
    Fetches nurse clinical notes for a patient.
    """
    return repository.get_nurse_notes_by_patient(db, patient_id)

@app.post("/api/patients/{patient_id}/notes")
def api_create_note(patient_id: str, payload: NurseNoteCreate, db: Session = Depends(get_db)):
    """
    Appends a new nurse clinical note.
    """
    note_data = payload.dict()
    note_data["patient_id"] = patient_id
    return repository.create_nurse_note(db, note_data)

@app.get("/api/patients/{patient_id}/shift-reports")
def api_get_reports(patient_id: str, db: Session = Depends(get_db)):
    """
    Fetches shift handover reports compiled for a patient.
    """
    return repository.get_shift_reports_by_patient(db, patient_id)

@app.post("/api/patients/{patient_id}/shift-reports")
def api_save_report(patient_id: str, payload: ShiftReportSave, db: Session = Depends(get_db)):
    """
    Manually saves a shift handover report.
    """
    report_data = payload.dict()
    report_data["patient_id"] = patient_id
    if not report_data.get("timestamp"):
        report_data["timestamp"] = datetime.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ")
    return repository.create_shift_report(db, report_data)

@app.get("/api/patients/{patient_id}/predictions")
def api_get_latest_prediction(patient_id: str, db: Session = Depends(get_db)):
    """
    Fetches the latest AI safety-to-crash and NEWS2 predictions.
    """
    return repository.get_latest_ai_prediction(db, patient_id)

# Shift Handover automated synthesis with real AI API integration

@app.post("/api/handover/generate")
def generate_handover_bullet_points(payload: HandoverRequest, db: Session = Depends(get_db)):
    """
    Generates Shift Handover report bullets using either direct AI API synthesis
    or our fallback expert system, saving the report automatically in PostgreSQL.
    """
    if payload.patient is not None:
        patient_id = payload.patient.id
        name = payload.patient.name
        age = payload.patient.age
        vitals = payload.patient.vitals
        admission_reason = payload.patient.admissionReason
    elif payload.patientId and payload.name and payload.vitals is not None:
        patient_id = payload.patientId
        name = payload.name
        age = payload.age or 0
        vitals = payload.vitals
        admission_reason = payload.admissionReason or ""
    else:
        raise HTTPException(status_code=400, detail="Body must include a patient object.")
    drill_mode = payload.drillMode

    # 1. Try to synthesize using Gemini if API key is present
    bullets = generate_gemini_handover(patient_id, name, age, vitals, admission_reason, drill_mode)
    
    # 2. Fall back to clinical rules if Gemini fails or is not configured
    if not bullets:
        bullets = generate_fallback_handover(patient_id, name, age, vitals, admission_reason, drill_mode)

    # 3. Format and save in PostgreSQL under shift_reports table
    time_now_str = datetime.datetime.utcnow().strftime("%H:%M:%S")
    report_text = f"Compiled shift summary for {name}. Status: {'CRITICAL' if drill_mode else 'STABLE'}."
    
    report_entry = {
        "patient_id": patient_id,
        "report_text": report_text,
        "bullets": bullets,
        "timestamp": time_now_str
    }
    
    try:
        repository.create_shift_report(db, report_entry)
        print(f"[SQL] Successfully saved compiled shift report in PostgreSQL for {name} ({patient_id})")
    except Exception as e:
        print(f"[SQL] Failed to save shift report: {e}")

    return {
        "bullets": bullets,
        "source": "rules",
        "timestamp": datetime.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ")
    }


def generate_gemini_handover(patient_id: str, name: str, age: int, vitals: dict, admission_reason: str, drill_mode: bool) -> Optional[List[str]]:
    """
    Submits details direct to Google AI API via REST HTTP. Runs structured JSON response models.
    """
    gemini_key = os.environ.get("AI_API_KEY")
    if not gemini_key or gemini_key == "MY_AI_API_KEY":
        return None

    prompt = f"""
    You are a senior nursing coordinator. Generate exactly three professional, high-fidelity shift handover bullets
    for patient {name} based on the telemetry data. No intro or outro text. Return a JSON list of exactly 3 strings.

    Patient Profile:
    - ID: {patient_id}
    - Age: {age}
    - Admission Diagnosis: {admission_reason}
    - Emergency drill state active: {drill_mode}

    Current Telemetry Metrics:
    - SpO2: {vitals.get('spo2') or 97}%
    - Heart Rate: {vitals.get('heartRate') or vitals.get('heart_rate') or 72} BPM
    - Respiratory Rate: {vitals.get('respiratoryRate') or vitals.get('respiratory_rate') or 16}/min
    - Temperature: {vitals.get('temperature') or 37.0}°C
    """

    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={gemini_key}"
    headers = {"Content-Type": "application/json"}
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "responseMimeType": "application/json"
        }
    }
    try:
        res = requests.post(url, json=payload, headers=headers, timeout=5)
        if res.status_code == 200:
            content = res.json()
            raw_text = content["candidates"][0]["content"]["parts"][0]["text"]
            bullets = json.loads(raw_text.strip())
            if isinstance(bullets, list) and len(bullets) > 0:
                return bullets[:3]
    except Exception as e:
        print(f"[AI API Exception] {e}")
    return None


def generate_fallback_handover(patient_id: str, name: str, age: int, vitals: dict, admission_reason: str, drill_mode: bool) -> List[str]:
    """
    Deterministic clinical expert fallback generator.
    """
    spo2 = vitals.get('spo2') or 97
    heart_rate = vitals.get('heartRate') or vitals.get('heart_rate') or 72
    respiratory_rate = vitals.get('respiratoryRate') or vitals.get('respiratory_rate') or 16
    temperature = vitals.get('temperature') or 37.0

    if drill_mode:
        if patient_id == "PT-004":
            return [
                f"CRITICAL sepsis cycle ongoing: Flushed thermal profile with hyperthermia ({temperature}°C) accompanied by systemic tachycardia ({heart_rate} BPM).",
                f"Compound interactions triggered: Non-linear multiplier active due to respiratory distress ({respiratory_rate} breath rate) and blood pressure decompensation.",
                f"Escalating post-operative review: Core culture labs drawn, sepsis defense package fully engaged. Keep under contiguous CCU visual frame."
            ]
        elif patient_id == "PT-002":
            return [
                f"Pneumonia progression monitored: SpO2 levels dipped to critical {spo2}% demanding rapid oxygenation escalation.",
                f"Severe hyperventilation state active: Respiratory rate sitting at high {respiratory_rate}/min. Patient placed under high-flow nasal cannula.",
                f"Emergency telemetry alerts broadcast: Clinicians focused on preventing immediate ICU respiratory collapse threshold."
            ]
        else:
            return [
                f"CRITICAL clinical emergency drill active: Multi-modal vital signs shifted into acute ranges (SpO2 {spo2}%, HR {heart_rate} BPM).",
                f"High-frequency bedside observation required: Clinical team focused close telemetry tracking.",
                f"SIRS core markers met: Body temperature logged at {temperature}°C. continuous visual and computer-vision audits active."
            ]
    else:
        return [
            f"Patient {name} clinically stable over shift monitoring timeline: Hemodynamic parameters sustained perfectly within normal target margins.",
            f"Telemetry signals clean: Noise reduction filter validates continuous signal trace clean and uninterrupted (SpO2 {spo2}%).",
            f"Continue standard telemetry routine and support plan: Physical recovery indicators and general discharge markers remain positive."
        ]


# Real-time WebSocket Telemetry Stream

@app.websocket("/ws/telemetry")
async def telemetry_stream(websocket: WebSocket):
    await websocket.accept()
    print("[WS] Console client connected to ward stream")
    db = SessionLocal()
    try:
        while True:
            patients_list = repository.get_patients(db)
            timestamp = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
            telemetry_snapshot = []

            for p in patients_list:
                v_hist = repository.get_patient_vital_history(db, p.id, limit=30)
                latest_v = v_hist[-1] if v_hist else None
                
                # Fetch existing or default base vitals
                current_spo2 = latest_v.spo2 if latest_v else 97.0
                current_hr = latest_v.heart_rate if latest_v else 72.0
                current_rr = latest_v.respiratory_rate if latest_v else 16.0
                current_temp = latest_v.temperature if latest_v else 37.0
                current_sys = latest_v.systolic if latest_v else 120.0
                current_dia = latest_v.diastolic if latest_v else 80.0

                # Introduce standard vital drift, and occasionally trigger mock clinical emergency
                if random.random() < 0.05: # 5% chance of sudden emergency drift (emergency simulator)
                    current_spo2 = max(82.0, current_spo2 - random.uniform(2.0, 5.0))
                    current_rr = min(32.0, current_rr + random.uniform(3.0, 6.0))
                    current_hr = min(140.0, current_hr + random.uniform(5.0, 15.0))
                    current_temp = min(40.5, max(35.0, current_temp + random.uniform(-0.5, 0.5)))
                else: # normal organic drift
                    current_spo2 = min(100.0, max(88.0, current_spo2 + random.uniform(-0.5, 0.5)))
                    current_hr = min(120.0, max(50.0, current_hr + random.uniform(-1.0, 1.0)))
                    current_rr = min(28.0, max(12.0, current_rr + random.uniform(-0.5, 0.5)))
                    current_temp = min(39.0, max(36.0, current_temp + random.uniform(-0.1, 0.1)))

                # Apply Sensor Artifact / Noise Filtering logic
                history_spo2_list = [v.spo2 for v in v_hist] if v_hist else [97.0]
                is_spo2_artifact, spo2_msg = noise_filter.is_artifact(history_spo2_list, current_spo2)
                
                # Save drifted vitals to PostgreSQL
                new_vital_data = {
                    "patient_id": p.id,
                    "spo2": round(current_spo2, 1),
                    "heart_rate": round(current_hr, 1),
                    "respiratory_rate": round(current_rr, 1),
                    "systolic": round(current_sys, 1),
                    "diastolic": round(current_dia, 1),
                    "temperature": round(current_temp, 1)
                }
                new_vital = repository.add_vital_reading(db, new_vital_data)

                # Execute multi-modal data fusion risk calculations
                fusion_analysis = MultiModalVitalFusionEngine.calculate_integrated_risk({
                    "spo2": current_spo2,
                    "heart_rate": current_hr,
                    "respiratory_rate": current_rr
                })

                # Persist the calculated AI prediction in PostgreSQL
                prediction_data = {
                    "patient_id": p.id,
                    "risk_score": fusion_analysis.get("risk_score", 0.0),
                    "severity": fusion_analysis.get("severity", "Low"),
                    "compound_decay_applied": fusion_analysis.get("compound_decay_applied", False),
                    "time_to_crash_mins": fusion_analysis.get("time_to_crash_mins", -1),
                    "clinical_guideline": fusion_analysis.get("clinical_guideline", ""),
                    "interventions": fusion_analysis.get("interventions", [])
                }
                repository.create_ai_prediction(db, prediction_data)

                # Update patient telemetry noise flags inside the Patient model too
                repository.update_patient_noise(db, p.id, is_spo2_artifact, spo2_msg if is_spo2_artifact else "Normal Signal Quality")

                bed_id = f"BED-{p.id.split('-')[-1]}" if '-' in p.id else f"BED-{p.id}"
                payload = {
                    "bedId": bed_id,
                    "patientName": p.name,
                    "timestamp": timestamp,
                    "vitals": {
                        "spo2": round(current_spo2, 1),
                        "heartRate": int(current_hr),
                        "respiratoryRate": int(current_rr),
                        "temperature": round(current_temp, 1),
                        "systolic": int(current_sys),
                        "diastolic": int(current_dia)
                    },
                    "telemetryState": {
                        "isNoiseDetected": is_spo2_artifact,
                        "noiseReason": spo2_msg if is_spo2_artifact else "Normal Signal Quality"
                    },
                    "fusionMetrics": fusion_analysis
                }
                telemetry_snapshot.append(payload)

            await websocket.send_text(json.dumps(telemetry_snapshot))
            await asyncio.sleep(2.0) # telemetry tick interval
    except WebSocketDisconnect:
        print("[WS] Console disconnected")
    finally:
        db.close()


# -----------------------------------------------------------------------------
# COLLABORATIVE MONITORING ENGINE (REAL-TIME WEBSOCKET ROUTING)
# -----------------------------------------------------------------------------

class CollaborationManager:
    def __init__(self):
        self.active_connections: Dict[str, WebSocket] = {}
        self.presence: Dict[str, dict] = {}  # userId -> { username, color, selectedPatientId, x, y }
        self.drawings: Dict[str, List[dict]] = {}  # key (e.g. ptId_camType) -> list of strokes
        self.resolved_alerts: List[str] = []  # list of alertIds that are collaboratively resolved

    async def connect(self, websocket: WebSocket, client_id: str):
        await websocket.accept()
        self.active_connections[client_id] = websocket
        # Send initial state
        initial_payload = {
            "type": "sync:initial",
            "presence": self.presence,
            "drawings": self.drawings,
            "resolvedAlerts": self.resolved_alerts
        }
        await websocket.send_json(initial_payload)

    def disconnect(self, client_id: str):
        if client_id in self.active_connections:
            del self.active_connections[client_id]
        if client_id in self.presence:
            del self.presence[client_id]

    async def broadcast(self, data: dict, skip_client_id: Optional[str] = None):
        for client_id, ws in list(self.active_connections.items()):
            if skip_client_id and client_id == skip_client_id:
                continue
            try:
                await ws.send_json(data)
            except Exception:
                self.disconnect(client_id)

collab_manager = CollaborationManager()

@app.websocket("/ws/collaboration")
async def collaboration_stream(websocket: WebSocket, clientId: str = Query(...)):
    await collab_manager.connect(websocket, clientId)
    print(f"[WS-COLLAB] Client connected: {clientId}")
    try:
        while True:
            # Wait for client messages
            data = await websocket.receive_json()
            event_type = data.get("type")
            payload = data.get("payload", {})

            if event_type == "presence:update":
                # Update visitor's current status and custom visual coordinates
                collab_manager.presence[clientId] = {
                    "userId": clientId,
                    "username": payload.get("username", "Anonymous Clinician"),
                    "color": payload.get("color", "#10B981"),
                    "selectedPatientId": payload.get("selectedPatientId"),
                    "x": payload.get("x", 0),
                    "y": payload.get("y", 0),
                    "timestamp": time.time()
                }
                # Broadcast presence list
                await collab_manager.broadcast({
                    "type": "presence:list",
                    "presence": collab_manager.presence
                })

            elif event_type == "draw:stroke":
                # Save stroke to drawing dictionary representing selected camera canvas
                key = payload.get("key") # patientId_cameraType
                if key:
                    if key not in collab_manager.drawings:
                        collab_manager.drawings[key] = []
                    collab_manager.drawings[key].append(payload.get("stroke"))
                    # Broadcast stroke to other connected clinicians
                    await collab_manager.broadcast({
                        "type": "draw:stroke",
                        "clientId": clientId,
                        "key": key,
                        "stroke": payload.get("stroke")
                    }, skip_client_id=clientId)

            elif event_type == "draw:clear":
                # Clear drawing cache for a specific clinical camera view
                key = payload.get("key")
                if key in collab_manager.drawings:
                    collab_manager.drawings[key] = []
                await collab_manager.broadcast({
                    "type": "draw:clear",
                    "clientId": clientId,
                    "key": key
                })

            elif event_type == "alert:resolve":
                # Collaborative alarm resolution
                alert_id = payload.get("alertId")
                resolved_by = payload.get("resolvedBy", "Clinician Partner")
                if alert_id and alert_id not in collab_manager.resolved_alerts:
                    collab_manager.resolved_alerts.append(alert_id)
                await collab_manager.broadcast({
                     "type": "alert:resolve",
                     "alertId": alert_id,
                     "resolvedBy": resolved_by
                })

            elif event_type == "note:sync":
                # Forward clinical notes synchronization trigger
                await collab_manager.broadcast({
                     "type": "note:sync",
                     "patientId": payload.get("patientId"),
                     "author": payload.get("author")
                }, skip_client_id=clientId)

    except WebSocketDisconnect:
        collab_manager.disconnect(clientId)
        print(f"[WS-COLLAB] Client disconnected: {clientId}")
        # Broadcast updated presence stream
        await collab_manager.broadcast({
            "type": "presence:list",
            "presence": collab_manager.presence
        })
    except Exception as e:
        print(f"[WS-COLLAB ERROR] {e}")
        collab_manager.disconnect(clientId)

