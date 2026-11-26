"""Audit Events, Staff Review Tasks, and Idempotency Models"""
import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from backend.app.db.session import Base


def generate_uuid():
    return str(uuid.uuid4())


class AuditEvent(Base):
    """Operational audit trail recording system actions (never private LLM chain-of-thought)."""
    __tablename__ = "audit_events"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    clinic_id = Column(String(36), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False, index=True)
    actor_type = Column(String(32), nullable=False)  # patient, staff, system, webhook, ai_tool
    actor_id = Column(String(64), nullable=True)
    event_type = Column(String(64), nullable=False, index=True)
    details = Column(Text, nullable=True)  # JSON metadata
    correlation_id = Column(String(64), nullable=True, index=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)


class StaffReviewTask(Base):
    """Escalation task requiring clinic staff manual intervention."""
    __tablename__ = "staff_review_tasks"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    clinic_id = Column(String(36), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False, index=True)
    task_type = Column(String(64), nullable=False, index=True)  # paid_slot_lost, external_write_uncertain, doctor_disruption_unresolved, reschedule_conflict
    appointment_id = Column(String(36), ForeignKey("appointments.id", ondelete="SET NULL"), nullable=True)
    session_id = Column(String(36), ForeignKey("booking_sessions.id", ondelete="SET NULL"), nullable=True)
    payment_id = Column(String(36), ForeignKey("payments.id", ondelete="SET NULL"), nullable=True)
    reason = Column(Text, nullable=False)
    
    # States: OPEN, IN_REVIEW, RESOLVED
    status = Column(String(32), default="OPEN", nullable=False, index=True)
    assigned_to = Column(String(36), ForeignKey("staff_users.id", ondelete="SET NULL"), nullable=True)
    resolution_notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)


class IdempotencyRecord(Base):
    """Idempotency store for API requests preventing duplicate effects."""
    __tablename__ = "idempotency_records"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    clinic_id = Column(String(36), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False, index=True)
    idempotency_key = Column(String(128), nullable=False, index=True)
    request_path = Column(String(255), nullable=False)
    request_fingerprint = Column(String(64), nullable=False)
    
    # States: IN_PROGRESS, COMPLETED, FAILED
    status = Column(String(32), default="IN_PROGRESS", nullable=False)
    response_code = Column(Integer, nullable=True)
    response_body = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False, index=True)

    __table_args__ = (
        UniqueConstraint("clinic_id", "idempotency_key", name="uq_clinic_idempotency_key"),
    )
