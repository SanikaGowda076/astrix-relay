"""Clinic Connector Configuration and External Operation Attempts Models"""
import uuid
from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, String, Text
from sqlalchemy.orm import relationship
from backend.app.db.session import Base


def generate_uuid():
    return str(uuid.uuid4())


class ConnectorConfiguration(Base):
    """Encrypted clinic connector integration credentials (Google Calendar, Clinic REST)."""
    __tablename__ = "connector_configurations"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    clinic_id = Column(String(36), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False, index=True)
    connector_type = Column(String(32), nullable=False)  # google_calendar, mock_clinic
    is_enabled = Column(Boolean, default=True, nullable=False)
    encrypted_config = Column(Text, nullable=False)  # Encrypted with CONNECTOR_ENCRYPTION_KEY
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)

    clinic = relationship("Clinic", back_populates="connectors")


class ConnectorOperationAttempt(Base):
    """Durable audit of external connector write attempts to reconcile uncertain outcomes."""
    __tablename__ = "connector_operation_attempts"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    clinic_id = Column(String(36), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False, index=True)
    connector_type = Column(String(32), nullable=False, index=True)
    operation = Column(String(64), nullable=False, index=True)
    client_reference = Column(String(128), nullable=False, index=True)
    
    # States: ATTEMPTED, SUCCEEDED, FAILED, UNCERTAIN
    status = Column(String(32), nullable=False, default="ATTEMPTED", index=True)
    request_payload = Column(Text, nullable=True)
    response_payload = Column(Text, nullable=True)
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)
