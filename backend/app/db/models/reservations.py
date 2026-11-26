"""Reservation and Exclusive Hold Models"""
import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, ForeignKey, Index, Integer, String
from sqlalchemy.orm import relationship
from backend.app.db.session import Base


def generate_uuid():
    return str(uuid.uuid4())


class Reservation(Base):
    """Exclusive slot hold or confirmed occupancy protecting doctor and resources."""
    __tablename__ = "reservations"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    clinic_id = Column(String(36), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False, index=True)
    public_id = Column(String(64), unique=True, index=True, nullable=False, default=lambda: f"hld_{uuid.uuid4().hex[:12]}")
    session_id = Column(String(36), ForeignKey("booking_sessions.id", ondelete="CASCADE"), nullable=True, index=True)
    doctor_id = Column(String(36), ForeignKey("doctors.id", ondelete="CASCADE"), nullable=False, index=True)
    service_id = Column(String(36), ForeignKey("services.id", ondelete="CASCADE"), nullable=False, index=True)
    resource_id = Column(String(36), ForeignKey("resources.id", ondelete="SET NULL"), nullable=True, index=True)

    # Core appointment interval: [start_time, end_time)
    start_time = Column(DateTime(timezone=True), nullable=False, index=True)
    end_time = Column(DateTime(timezone=True), nullable=False, index=True)

    # Total occupied window including before/after buffers
    buffer_start_time = Column(DateTime(timezone=True), nullable=False, index=True)
    buffer_end_time = Column(DateTime(timezone=True), nullable=False, index=True)

    # Status: HELD, CONFIRMED, EXPIRED, RELEASED
    status = Column(String(32), nullable=False, default="HELD", index=True)
    hold_expires_at = Column(DateTime(timezone=True), nullable=False, index=True)
    version = Column(Integer, default=1, nullable=False)

    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)

    __table_args__ = (
        Index("ix_res_doc_active", "doctor_id", "status", "buffer_start_time", "buffer_end_time"),
    )

    session = relationship("BookingSession", back_populates="reservations")
    doctor = relationship("Doctor", back_populates="reservations")
    service = relationship("Service", back_populates="reservations")
    resource = relationship("Resource", back_populates="reservations")
    appointment = relationship("Appointment", back_populates="reservation", uselist=False)
