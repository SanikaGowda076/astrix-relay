"""Patient, Contact Points, and Consent Models"""
import uuid
from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, String, Text
from sqlalchemy.orm import relationship
from backend.app.db.session import Base


def generate_uuid():
    return str(uuid.uuid4())


class Patient(Base):
    """Patient record. Shared family phone numbers are supported without global merging."""
    __tablename__ = "patients"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    clinic_id = Column(String(36), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False, index=True)
    public_id = Column(String(64), unique=True, index=True, nullable=False, default=lambda: f"pat_{uuid.uuid4().hex[:12]}")
    full_name = Column(String(255), nullable=False)
    mobile = Column(String(32), nullable=False, index=True)
    email = Column(String(255), nullable=True)
    date_of_birth = Column(String(10), nullable=True)  # YYYY-MM-DD
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)

    contact_points = relationship("PatientContactPoint", back_populates="patient", cascade="all, delete-orphan")
    appointments = relationship("Appointment", back_populates="patient")


class PatientContactPoint(Base):
    """Contact points for a patient, allowing multiple family members to share a phone number."""
    __tablename__ = "patient_contact_points"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    clinic_id = Column(String(36), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False, index=True)
    patient_id = Column(String(36), ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True)
    contact_type = Column(String(16), nullable=False, default="phone")  # phone, email, whatsapp
    value = Column(String(255), nullable=False, index=True)
    is_verified = Column(Boolean, default=False, nullable=False)
    verified_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    patient = relationship("Patient", back_populates="contact_points")


class ConsentRecord(Base):
    """Audit record of explicit patient consent."""
    __tablename__ = "consent_records"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    clinic_id = Column(String(36), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False, index=True)
    session_id = Column(String(36), ForeignKey("booking_sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    consent_type = Column(String(64), nullable=False, default="booking_terms_and_data_privacy")
    consented_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    ip_hash = Column(String(64), nullable=True)
    user_agent = Column(Text, nullable=True)
    version = Column(String(16), default="1.0", nullable=False)
