"""Booking Session Service
Manages session creation, explicit consent, state transitions, and audit logging.
"""
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional
from sqlalchemy.orm import Session

from backend.app.core.errors import (
    AstrixError,
    ConsentRequiredError,
    NotFoundError,
    VerificationRequiredError,
)
from backend.app.db.models.audit import AuditEvent
from backend.app.db.models.patients import ConsentRecord, Patient
from backend.app.db.models.sessions import BookingConstraintVersion, BookingSession

ALLOWED_TRANSITIONS = {
    "DRAFT": ["CONSENTED", "CANCELLED"],
    "CONSENTED": ["OPTIONS_PRESENTED", "HELD", "CANCELLED"],
    "OPTIONS_PRESENTED": ["HELD", "OPTIONS_PRESENTED", "CANCELLED"],
    "HELD": ["IDENTITY_VERIFIED", "HOLD_EXPIRED", "CANCELLED"],
    "IDENTITY_VERIFIED": ["PAYMENT_PENDING", "HOLD_EXPIRED", "BACKEND_CONFIRMING", "CONFIRMED", "CANCELLED"],
    "PAYMENT_PENDING": ["PAID_UNCONFIRMED", "BACKEND_CONFIRMING", "HOLD_EXPIRED", "CANCELLED"],
    "PAID_UNCONFIRMED": ["BACKEND_CONFIRMING", "RECOVERY_REQUIRED", "STAFF_REVIEW_REQUIRED"],
    "BACKEND_CONFIRMING": ["CONFIRMED", "STAFF_REVIEW_REQUIRED", "RECOVERY_REQUIRED"],
    "HOLD_EXPIRED": ["HELD", "CANCELLED"],
    "RECOVERY_REQUIRED": ["HELD", "BACKEND_CONFIRMING", "STAFF_REVIEW_REQUIRED", "CANCELLED"],
    "STAFF_REVIEW_REQUIRED": ["CONFIRMED", "CANCELLED"],
    "CONFIRMED": [],
    "CANCELLED": [],
}


class SessionService:
    @staticmethod
    def create_session(db: Session, clinic_id: str, channel: str = "web_widget") -> BookingSession:
        session = BookingSession(
            clinic_id=clinic_id,
            state="DRAFT",
            channel=channel,
        )
        db.add(session)
        db.flush()

        # Create initial draft constraint version
        constraint = BookingConstraintVersion(
            clinic_id=clinic_id,
            session_id=session.id,
            version=1,
            is_approved=True,
            approval_source="patient_initial",
        )
        db.add(constraint)
        db.flush()
        return session

    @staticmethod
    def transition_state(
        db: Session,
        session: BookingSession,
        new_state: str,
        reason: str,
        actor: str = "system",
        correlation_id: Optional[str] = None,
    ) -> BookingSession:
        """Enforces deterministic state transitions and logs an audit trail."""
        current_state = session.state
        if new_state not in ALLOWED_TRANSITIONS.get(current_state, []):
            raise AstrixError(
                code="INVALID_STATE_TRANSITION",
                message=f"Cannot transition booking session from {current_state} to {new_state}.",
                status_code=400,
            )

        session.state = new_state
        db.flush()

        # Record operational audit trail
        audit = AuditEvent(
            clinic_id=session.clinic_id,
            actor_type=actor,
            actor_id=str(session.id),
            event_type="SESSION_STATE_TRANSITION",
            details=f"From {current_state} to {new_state}. Reason: {reason}",
            correlation_id=correlation_id,
        )
        db.add(audit)
        db.flush()
        return session

    @staticmethod
    def record_consent(
        db: Session,
        session_id: str,
        consent_type: str = "booking_terms_and_data_privacy",
        ip_hash: Optional[str] = None,
        user_agent: Optional[str] = None,
    ) -> BookingSession:
        session = db.query(BookingSession).filter(BookingSession.id == session_id).first()
        if not session:
            raise NotFoundError("Booking session not found.")

        consent = ConsentRecord(
            clinic_id=session.clinic_id,
            session_id=session.id,
            consent_type=consent_type,
            ip_hash=ip_hash,
            user_agent=user_agent,
        )
        db.add(consent)
        session.is_consent_given = True
        return SessionService.transition_state(db, session, "CONSENTED", reason="Explicit patient consent accepted.")

    @staticmethod
    def verify_consent(session: BookingSession):
        if not session.is_consent_given:
            raise ConsentRequiredError("Patient must consent before accessing clinic booking services.")

    @staticmethod
    def verify_identity_status(session: BookingSession):
        if not session.is_identity_verified:
            raise VerificationRequiredError("Patient mobile identity verification via OTP is required.")
