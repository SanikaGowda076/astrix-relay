"""Staff User and Membership Models"""
import uuid
from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import relationship
from backend.app.db.session import Base


def generate_uuid():
    return str(uuid.uuid4())


class StaffUser(Base):
    __tablename__ = "staff_users"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    email = Column(String(255), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    full_name = Column(String(255), nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)

    memberships = relationship("ClinicStaffMembership", back_populates="staff_user", cascade="all, delete-orphan")
    sessions = relationship("StaffSession", back_populates="staff_user", cascade="all, delete-orphan")


class ClinicStaffMembership(Base):
    __tablename__ = "clinic_staff_memberships"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    clinic_id = Column(String(36), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False, index=True)
    staff_user_id = Column(String(36), ForeignKey("staff_users.id", ondelete="CASCADE"), nullable=False, index=True)
    role = Column(String(32), nullable=False, default="receptionist")  # owner, admin, receptionist
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    __table_args__ = (
        UniqueConstraint("clinic_id", "staff_user_id", name="uq_clinic_staff"),
    )

    clinic = relationship("Clinic", back_populates="staff_memberships")
    staff_user = relationship("StaffUser", back_populates="memberships")


class StaffSession(Base):
    __tablename__ = "staff_sessions"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    staff_user_id = Column(String(36), ForeignKey("staff_users.id", ondelete="CASCADE"), nullable=False, index=True)
    refresh_token_hash = Column(String(128), unique=True, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    revoked_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    staff_user = relationship("StaffUser", back_populates="sessions")
