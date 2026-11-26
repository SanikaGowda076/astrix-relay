"""Doctor, Service, and Clinic Resource Models"""
import uuid
from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import relationship
from backend.app.db.session import Base


def generate_uuid():
    return str(uuid.uuid4())


class Doctor(Base):
    __tablename__ = "doctors"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    clinic_id = Column(String(36), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False, index=True)
    public_id = Column(String(64), unique=True, index=True, nullable=False, default=lambda: f"doc_{uuid.uuid4().hex[:12]}")
    name = Column(String(255), nullable=False)
    specialization = Column(String(255), nullable=False)
    bio = Column(Text, nullable=True)
    languages = Column(String(255), default="en,hi")  # Comma-separated: en, hi, kn
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    clinic = relationship("Clinic", back_populates="doctors")
    doctor_services = relationship("DoctorService", back_populates="doctor", cascade="all, delete-orphan")
    schedule_rules = relationship("ScheduleRule", back_populates="doctor", cascade="all, delete-orphan")
    schedule_exceptions = relationship("ScheduleException", back_populates="doctor", cascade="all, delete-orphan")
    reservations = relationship("Reservation", back_populates="doctor")
    appointments = relationship("Appointment", back_populates="doctor")


class Service(Base):
    __tablename__ = "services"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    clinic_id = Column(String(36), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False, index=True)
    public_id = Column(String(64), unique=True, index=True, nullable=False, default=lambda: f"srv_{uuid.uuid4().hex[:12]}")
    name = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    duration_minutes = Column(Integer, nullable=False, default=30)
    buffer_before_minutes = Column(Integer, nullable=False, default=5)
    buffer_after_minutes = Column(Integer, nullable=False, default=5)
    price_minor = Column(Integer, nullable=False, default=50000)  # Minor units (e.g. 50000 = 500.00 INR)
    currency = Column(String(3), nullable=False, default="INR")
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    clinic = relationship("Clinic", back_populates="services")
    doctor_services = relationship("DoctorService", back_populates="service", cascade="all, delete-orphan")
    reservations = relationship("Reservation", back_populates="service")
    appointments = relationship("Appointment", back_populates="service")


class DoctorService(Base):
    __tablename__ = "doctor_services"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    clinic_id = Column(String(36), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False, index=True)
    doctor_id = Column(String(36), ForeignKey("doctors.id", ondelete="CASCADE"), nullable=False, index=True)
    service_id = Column(String(36), ForeignKey("services.id", ondelete="CASCADE"), nullable=False, index=True)
    custom_duration_minutes = Column(Integer, nullable=True)
    custom_price_minor = Column(Integer, nullable=True)

    __table_args__ = (
        UniqueConstraint("doctor_id", "service_id", name="uq_doctor_service"),
    )

    doctor = relationship("Doctor", back_populates="doctor_services")
    service = relationship("Service", back_populates="doctor_services")


class Resource(Base):
    """Exclusive clinic facility resource (e.g., Dental Chair 1, Consultation Room B)."""
    __tablename__ = "resources"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    clinic_id = Column(String(36), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False, index=True)
    public_id = Column(String(64), unique=True, index=True, nullable=False, default=lambda: f"res_{uuid.uuid4().hex[:12]}")
    name = Column(String(255), nullable=False)
    resource_type = Column(String(64), nullable=False, default="chair")
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    clinic = relationship("Clinic", back_populates="resources")
    reservations = relationship("Reservation", back_populates="resource")
