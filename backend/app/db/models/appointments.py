"""Appointment, Change Request, and Recovery Offer Models"""
import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship
from backend.app.db.session import Base


def generate_uuid():
    return str(uuid.uuid4())


class Appointment(Base):
    """Confirmed clinic appointment."""
    __tablename__ = "appointments"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    clinic_id = Column(String(36), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False, index=True)
    public_id = Column(String(64), unique=True, index=True, nullable=False, default=lambda: f"apt_{uuid.uuid4().hex[:12]}")
    patient_id = Column(String(36), ForeignKey("patients.id", ondelete="RESTRICT"), nullable=False, index=True)
    doctor_id = Column(String(36), ForeignKey("doctors.id", ondelete="RESTRICT"), nullable=False, index=True)
    service_id = Column(String(36), ForeignKey("services.id", ondelete="RESTRICT"), nullable=False, index=True)
    reservation_id = Column(String(36), ForeignKey("reservations.id", ondelete="RESTRICT"), nullable=False, unique=True)

    # Status: CONFIRMED, RESCHEDULED, CANCELLED, COMPLETED, NO_SHOW
    status = Column(String(32), nullable=False, default="CONFIRMED", index=True)
    start_time = Column(DateTime(timezone=True), nullable=False, index=True)
    end_time = Column(DateTime(timezone=True), nullable=False, index=True)
    fee_minor = Column(Integer, nullable=False)
    currency = Column(String(3), nullable=False, default="INR")

    external_calendar_id = Column(String(255), nullable=True)  # e.g., Google Calendar event ID
    external_reference = Column(String(255), nullable=True, index=True)  # Stable client reference for reconciliation
    cancellation_policy_snapshot = Column(Text, nullable=True)  # JSON snapshot of policy at booking time
    notes = Column(Text, nullable=True)

    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)

    clinic = relationship("Clinic", back_populates="appointments")
    patient = relationship("Patient", back_populates="appointments")
    doctor = relationship("Doctor", back_populates="appointments")
    service = relationship("Service", back_populates="appointments")
    reservation = relationship("Reservation", back_populates="appointment")
    change_requests = relationship("AppointmentChangeRequest", back_populates="appointment", cascade="all, delete-orphan")
    recovery_offers = relationship("RecoveryOffer", back_populates="appointment", cascade="all, delete-orphan")
    payments = relationship("Payment", back_populates="appointment")


class AppointmentChangeRequest(Base):
    """Tracks requested rescheduling or cancellation quotes and sagas."""
    __tablename__ = "appointment_change_requests"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    clinic_id = Column(String(36), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False, index=True)
    appointment_id = Column(String(36), ForeignKey("appointments.id", ondelete="CASCADE"), nullable=False, index=True)
    change_type = Column(String(32), nullable=False)  # reschedule, cancel
    proposed_start_time = Column(DateTime(timezone=True), nullable=True)
    proposed_end_time = Column(DateTime(timezone=True), nullable=True)
    proposed_doctor_id = Column(String(36), nullable=True)
    reason = Column(Text, nullable=True)
    price_difference_minor = Column(Integer, default=0, nullable=False)
    refund_amount_minor = Column(Integer, default=0, nullable=False)
    status = Column(String(32), nullable=False, default="PENDING")  # PENDING, APPROVED, EXECUTED, REJECTED
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    appointment = relationship("Appointment", back_populates="change_requests")


class RecoveryOffer(Base):
    """Doctor Unavailability Rescue Loop: proactive alternative slot offers."""
    __tablename__ = "recovery_offers"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    clinic_id = Column(String(36), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False, index=True)
    appointment_id = Column(String(36), ForeignKey("appointments.id", ondelete="CASCADE"), nullable=False, index=True)
    alternative_doctor_id = Column(String(36), ForeignKey("doctors.id", ondelete="CASCADE"), nullable=False)
    alternative_service_id = Column(String(36), ForeignKey("services.id", ondelete="CASCADE"), nullable=False)
    proposed_start_time = Column(DateTime(timezone=True), nullable=False)
    proposed_end_time = Column(DateTime(timezone=True), nullable=False)
    fee_difference_minor = Column(Integer, default=0, nullable=False)
    status = Column(String(32), nullable=False, default="OFFERED")  # OFFERED, ACCEPTED, EXPIRED, DECLINED
    expires_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    appointment = relationship("Appointment", back_populates="recovery_offers")
