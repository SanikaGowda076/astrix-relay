"""Booking Session and Booking Pact Constraint Models"""
import uuid
from datetime import datetime, timedelta, timezone
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship
from backend.app.db.session import Base


def generate_uuid():
    return str(uuid.uuid4())


class BookingSession(Base):
    """Ephemeral, consent-aware patient booking conversation/flow session."""
    __tablename__ = "booking_sessions"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    clinic_id = Column(String(36), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False, index=True)
    public_id = Column(String(64), unique=True, index=True, nullable=False, default=lambda: f"ses_{uuid.uuid4().hex[:12]}")
    patient_id = Column(String(36), ForeignKey("patients.id", ondelete="SET NULL"), nullable=True, index=True)
    
    # State machine: DRAFT -> CONSENTED -> OPTIONS_PRESENTED -> HELD -> IDENTITY_VERIFIED -> PAYMENT_PENDING -> PAID_UNCONFIRMED -> BACKEND_CONFIRMING -> CONFIRMED
    # Exception states: HOLD_EXPIRED, RECOVERY_REQUIRED, STAFF_REVIEW_REQUIRED, CANCELLED
    state = Column(String(32), nullable=False, default="DRAFT", index=True)
    channel = Column(String(32), nullable=False, default="web_widget")
    patient_mobile = Column(String(32), nullable=True)
    patient_name = Column(String(255), nullable=True)
    is_consent_given = Column(Boolean, default=False, nullable=False)
    is_identity_verified = Column(Boolean, default=False, nullable=False)
    current_reservation_id = Column(String(36), nullable=True)
    current_payment_id = Column(String(36), nullable=True)
    notes = Column(Text, nullable=True)

    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    expires_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc) + timedelta(hours=2), nullable=False)
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)

    constraint_versions = relationship("BookingConstraintVersion", back_populates="session", cascade="all, delete-orphan")
    reservations = relationship("Reservation", back_populates="session")


class BookingConstraintVersion(Base):
    """Booking Pact: versioned preferences and constraints agreed with patient."""
    __tablename__ = "booking_constraint_versions"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    clinic_id = Column(String(36), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False, index=True)
    session_id = Column(String(36), ForeignKey("booking_sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    version = Column(Integer, nullable=False, default=1)
    
    service_id = Column(String(36), nullable=True)
    doctor_id = Column(String(36), nullable=True)
    date_preference = Column(String(64), nullable=True)  # e.g., "2026-11-25" or "Wednesday"
    time_window_start = Column(String(8), nullable=True)  # "09:00"
    time_window_end = Column(String(8), nullable=True)    # "13:00"
    max_fee_minor = Column(Integer, nullable=True)
    currency = Column(String(3), default="INR", nullable=False)
    accessibility_requirements = Column(Text, nullable=True)  # JSON or comma-separated: wheelchair_access
    allow_doctor_change = Column(Boolean, default=False, nullable=False)
    allow_automatic_reschedule = Column(Boolean, default=False, nullable=False)
    
    is_approved = Column(Boolean, default=True, nullable=False)
    approval_source = Column(String(32), default="patient_initial", nullable=False)  # patient_initial, patient_explicit_approval, staff_override
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    session = relationship("BookingSession", back_populates="constraint_versions")
