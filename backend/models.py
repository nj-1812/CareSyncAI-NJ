import datetime
from sqlalchemy import Column, String, Integer, Float, Boolean, DateTime, ForeignKey, Text, JSON
from sqlalchemy.orm import relationship
from backend.database import Base

class Patient(Base):
    __tablename__ = "patients"

    id = Column(String(50), primary_key=True)  # e.g., 'PT-001'
    name = Column(String(100), nullable=False)
    age = Column(Integer, nullable=True)
    ward = Column(String(50), default="General")  # ICU-A, ICU-B, CCU, General
    admission_reason = Column(Text, nullable=True)
    trend = Column(String(50), default="stable")  # stable, improving, deteriorating
    assigned_nurse = Column(String(100), nullable=True)
    
    # Kaggle-style disease profile attributes
    disease = Column(String(100), nullable=True)
    fever = Column(String(10), nullable=True)
    cough = Column(String(10), nullable=True)
    fatigue = Column(String(10), nullable=True)
    difficulty_breathing = Column(String(10), nullable=True)
    gender = Column(String(20), nullable=True)
    cholesterol_level = Column(String(50), nullable=True)
    outcome = Column(String(50), nullable=True)

    # Telemetry and sensor states
    is_noise_detected = Column(Boolean, default=False)
    noise_reason = Column(String(255), default="Normal Signal Quality")
    time_to_crash = Column(Integer, default=-1)

    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)

    # Relationships
    vitals = relationship("Vital", back_populates="patient", cascade="all, delete-orphan")
    alerts = relationship("Alert", back_populates="patient", cascade="all, delete-orphan")
    nurse_notes = relationship("NurseNote", back_populates="patient", cascade="all, delete-orphan")
    shift_reports = relationship("ShiftReport", back_populates="patient", cascade="all, delete-orphan")
    ai_predictions = relationship("AIPrediction", back_populates="patient", cascade="all, delete-orphan")


class Vital(Base):
    __tablename__ = "vitals"

    id = Column(Integer, primary_key=True, autoincrement=True)
    patient_id = Column(String(50), ForeignKey("patients.id", ondelete="CASCADE"), nullable=False)
    spo2 = Column(Float, nullable=False)
    heart_rate = Column(Float, nullable=False)
    respiratory_rate = Column(Float, nullable=False)
    systolic = Column(Float, default=120.0)
    diastolic = Column(Float, default=80.0)
    temperature = Column(Float, default=37.0)
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)

    patient = relationship("Patient", back_populates="vitals")


class Alert(Base):
    __tablename__ = "alerts"

    id = Column(String(100), primary_key=True)  # UUID or custom ID
    patient_id = Column(String(50), ForeignKey("patients.id", ondelete="CASCADE"), nullable=False)
    patient_name = Column(String(100), nullable=True)
    ward = Column(String(50), nullable=True)
    vital_name = Column(String(50), nullable=True)
    value = Column(String(50), nullable=True)
    severity = Column(String(50), default="warning")  # warning, critical
    is_artifact = Column(Boolean, default=False)
    artifact_analysis = Column(JSON, nullable=True)  # Store robust context
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)
    timestamp_str = Column(String(100), nullable=True)

    patient = relationship("Patient", back_populates="alerts")


class NurseNote(Base):
    __tablename__ = "nurse_notes"

    id = Column(Integer, primary_key=True, autoincrement=True)
    patient_id = Column(String(50), ForeignKey("patients.id", ondelete="CASCADE"), nullable=False)
    note_text = Column(Text, nullable=False)
    author = Column(String(120), default="Staff Nurse")
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)

    patient = relationship("Patient", back_populates="nurse_notes")


class ShiftReport(Base):
    __tablename__ = "shift_reports"

    id = Column(Integer, primary_key=True, autoincrement=True)
    patient_id = Column(String(50), ForeignKey("patients.id", ondelete="CASCADE"), nullable=False)
    report_text = Column(Text, nullable=False)
    bullets = Column(JSON, nullable=True)  # structured bullet summaries
    timestamp = Column(String(100), nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    patient = relationship("Patient", back_populates="shift_reports")


class AIPrediction(Base):
    __tablename__ = "ai_predictions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    patient_id = Column(String(50), ForeignKey("patients.id", ondelete="CASCADE"), nullable=False)
    risk_score = Column(Float, nullable=False)
    severity = Column(String(50), default="Low")  # Critical, High, Moderate, Low
    compound_decay_applied = Column(Boolean, default=False)
    time_to_crash_mins = Column(Integer, default=-1)
    clinical_guideline = Column(Text, nullable=True)
    interventions = Column(JSON, nullable=True)
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)

    patient = relationship("Patient", back_populates="ai_predictions")
