import datetime
import random
from sqlalchemy.orm import Session
from sqlalchemy import desc
from backend import models

def seed_database_if_empty(db: Session):
    """
    Seeds the database with 8 initial ward patients if no patients exist.
    Also inserts initial mock vital entries so history graphs can populate immediately.
    """
    patient_count = db.query(models.Patient).count()
    if patient_count > 0:
        print(f"[SQL] Database already contains {patient_count} patients. Skipping seed.")
        return

    print("[SQL] Seeding database with initial clinical patient cohort...")

    initial_patients = [
        {
            "id": "PT-001",
            "name": "Eleanor Vance",
            "age": 68,
            "ward": "ICU-A",
            "admission_reason": "Post-op coronary bypass graft. Monitored for transient cardiac drift & desaturation hazards.",
            "trend": "improving",
            "disease": "Coronary Artery Disease",
            "fever": "No",
            "cough": "No",
            "fatigue": "Yes",
            "difficulty_breathing": "No",
            "gender": "Female",
            "cholesterol_level": "High",
            "outcome": "Positive"
        },
        {
            "id": "PT-002",
            "name": "Marcus Brody",
            "age": 72,
            "ward": "ICU-B",
            "admission_reason": "Acute exacerbation of bacterial pneumonia with rapid respiratory labor and high oxygen demand.",
            "trend": "deteriorating",
            "disease": "Pneumonia",
            "fever": "Yes",
            "cough": "Yes",
            "fatigue": "Yes",
            "difficulty_breathing": "Yes",
            "gender": "Male",
            "cholesterol_level": "Normal",
            "outcome": "Positive"
        },
        {
            "id": "PT-003",
            "name": "Sarah Connor",
            "age": 45,
            "ward": "CCU",
            "admission_reason": "Acute viral myocarditis with non-sustained ventricular runs and telemetry motion noise hurdles.",
            "trend": "stable",
            "disease": "Myocarditis",
            "fever": "Yes",
            "cough": "No",
            "fatigue": "Yes",
            "difficulty_breathing": "Yes",
            "gender": "Female",
            "cholesterol_level": "Normal",
            "outcome": "Positive"
        },
        {
            "id": "PT-004",
            "name": "John Doe",
            "age": 59,
            "ward": "ICU-A",
            "admission_reason": "Post-op abdominal surgery complicated by early signs of hyperthermic systemic inflammatory response synd.",
            "trend": "deteriorating",
            "disease": "Sepsis Profile",
            "fever": "Yes",
            "cough": "No",
            "fatigue": "Yes",
            "difficulty_breathing": "No",
            "gender": "Male",
            "cholesterol_level": "Normal",
            "outcome": "Negative"
        },
        {
            "id": "PT-005",
            "name": "Bruce Wayne",
            "age": 39,
            "ward": "General",
            "admission_reason": "Concussion safety hold. Intermittent sleep micro-adjustments with normal vitals template.",
            "trend": "stable",
            "disease": "Trauma Followup",
            "fever": "No",
            "cough": "No",
            "fatigue": "Yes",
            "difficulty_breathing": "No",
            "gender": "Male",
            "cholesterol_level": "Low",
            "outcome": "Positive"
        },
        {
            "id": "PT-006",
            "name": "Selina Kyle",
            "age": 34,
            "ward": "General",
            "admission_reason": "Standard hydration therapy for heat depletion. Normal respiratory rates and sinus rhythms.",
            "trend": "stable",
            "disease": "Dehydration",
            "fever": "No",
            "cough": "No",
            "fatigue": "Yes",
            "difficulty_breathing": "No",
            "gender": "Female",
            "cholesterol_level": "Normal",
            "outcome": "Positive"
        },
        {
            "id": "PT-007",
            "name": "Arthur Dent",
            "age": 42,
            "ward": "General",
            "admission_reason": "Visceral pain observation following minor gastro surgery. Standard telemetry is established.",
            "trend": "stable",
            "disease": "Gastroenteritis",
            "fever": "No",
            "cough": "No",
            "fatigue": "Yes",
            "difficulty_breathing": "No",
            "gender": "Male",
            "cholesterol_level": "Normal",
            "outcome": "Positive"
        },
        {
            "id": "PT-008",
            "name": "Clark Kent",
            "age": 31,
            "ward": "CCU",
            "admission_reason": "Atypical substernal pressure and transient ECG variance. Connect to continuous telemetry.",
            "trend": "stable",
            "disease": "Angina Observation",
            "fever": "No",
            "cough": "No",
            "fatigue": "No",
            "difficulty_breathing": "No",
            "gender": "Male",
            "cholesterol_level": "Normal",
            "outcome": "Positive"
        }
    ]

    for p_data in initial_patients:
        patient = models.Patient(
            id=p_data["id"],
            name=p_data["name"],
            age=p_data["age"],
            ward=p_data["ward"],
            admission_reason=p_data["admission_reason"],
            trend=p_data["trend"],
            disease=p_data["disease"],
            fever=p_data["fever"],
            cough=p_data["cough"],
            fatigue=p_data["fatigue"],
            difficulty_breathing=p_data["difficulty_breathing"],
            gender=p_data["gender"],
            cholesterol_level=p_data["cholesterol_level"],
            outcome=p_data["outcome"],
            is_noise_detected=False,
            noise_reason="Normal Signal Quality",
            time_to_crash=-1
        )
        db.add(patient)
    
    db.commit()

    # Create historical vitals entries for the patients
    for p_data in initial_patients:
        p_id = p_data["id"]
        # Seed several readings
        base_spo2 = 89.0 if p_id == "PT-002" else 97.0
        base_hr = 114.0 if p_id == "PT-002" else 72.0
        base_rr = 26.0 if p_id == "PT-002" else 16.0

        for offset in range(3, 0, -1):
            time_stamp = datetime.datetime.utcnow() - datetime.timedelta(seconds=offset * 10)
            vital = models.Vital(
                patient_id=p_id,
                spo2=base_spo2 + random.uniform(-0.5, 0.5),
                heart_rate=base_hr + random.uniform(-1.0, 1.0),
                respiratory_rate=base_rr + random.uniform(-0.5, 0.5),
                systolic=120.0 + random.uniform(-5, 5),
                diastolic=80.0 + random.uniform(-3, 3),
                temperature=37.0 + random.uniform(-0.2, 0.2),
                timestamp=time_stamp
            )
            db.add(vital)
    
    db.commit()
    print("[SQL] Database seeded successfully!")

# Patient CRUD
def get_patients(db: Session):
    return db.query(models.Patient).all()

def get_patient_by_id(db: Session, patient_id: str):
    return db.query(models.Patient).filter(models.Patient.id == patient_id).first()

def create_patient(db: Session, patient_data: dict):
    p = models.Patient(**patient_data)
    db.add(p)
    db.commit()
    db.refresh(p)
    return p

def update_patient_noise(db: Session, patient_id: str, is_noise: bool, reason: str):
    p = get_patient_by_id(db, patient_id)
    if p:
        p.is_noise_detected = is_noise
        p.noise_reason = reason
        db.commit()
        db.refresh(p)
    return p

# Vitals CRUD
def add_vital_reading(db: Session, vital_data: dict):
    v = models.Vital(**vital_data)
    db.add(v)
    db.commit()
    db.refresh(v)
    return v

def get_patient_vital_history(db: Session, patient_id: str, limit: int = 30):
    """
    Returns latest vital readings for a patient in ascending order of timestamp.
    """
    readings = db.query(models.Vital)\
                 .filter(models.Vital.patient_id == patient_id)\
                 .order_by(desc(models.Vital.timestamp))\
                 .limit(limit)\
                 .all()
    # Reverse to return ascending chronological order
    readings.reverse()
    return readings

# Alerts CRUD
def log_alert(db: Session, alert_data: dict):
    alert = models.Alert(**alert_data)
    db.add(alert)
    db.commit()
    db.refresh(alert)
    return alert

def get_alerts(db: Session, limit: int = 50):
    return db.query(models.Alert).order_by(desc(models.Alert.timestamp)).limit(limit).all()

# Nurse Notes CRUD
def create_nurse_note(db: Session, note_data: dict):
    n = models.NurseNote(**note_data)
    db.add(n)
    db.commit()
    db.refresh(n)
    return n

def get_nurse_notes_by_patient(db: Session, patient_id: str):
    return db.query(models.NurseNote)\
             .filter(models.NurseNote.patient_id == patient_id)\
             .order_by(desc(models.NurseNote.timestamp))\
             .all()

# Shift Reports CRUD
def create_shift_report(db: Session, report_data: dict):
    r = models.ShiftReport(**report_data)
    db.add(r)
    db.commit()
    db.refresh(r)
    return r

def get_shift_reports_by_patient(db: Session, patient_id: str):
    return db.query(models.ShiftReport)\
             .filter(models.ShiftReport.patient_id == patient_id)\
             .order_by(desc(models.ShiftReport.created_at))\
             .all()

# AI Predictions CRUD
def create_ai_prediction(db: Session, prediction_data: dict):
    p = models.AIPrediction(**prediction_data)
    db.add(p)
    db.commit()
    db.refresh(p)
    return p

def get_latest_ai_prediction(db: Session, patient_id: str):
    return db.query(models.AIPrediction)\
             .filter(models.AIPrediction.patient_id == patient_id)\
             .order_by(desc(models.AIPrediction.timestamp))\
             .first()
