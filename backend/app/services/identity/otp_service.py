"""OTP Service
Handles cryptographically secure challenge generation, attempt throttling,
HMAC hashing, and mobile identity verification.
"""
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional
from sqlalchemy.orm import Session

from backend.app.adapters.otp.base import BaseOtpAdapter, DevOtpAdapter
from backend.app.core.config import settings
from backend.app.core.errors import (
    AstrixError,
    NotFoundError,
    OtpAttemptsExceededError,
    OtpExpiredError,
    RateLimitedError,
)
from backend.app.core.security import generate_secure_otp, hash_otp_code, verify_otp_code
from backend.app.db.models.otp import OtpChallenge
from backend.app.db.models.patients import Patient, PatientContactPoint
from backend.app.db.models.sessions import BookingSession
from backend.app.services.booking.session_service import SessionService


def to_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


class OtpService:
    @staticmethod
    def request_otp(
        db: Session,
        session_id: str,
        mobile: str,
        patient_name: Optional[str] = None,
        otp_adapter: Optional[BaseOtpAdapter] = None,
    ) -> dict:
        session = db.query(BookingSession).filter(BookingSession.id == session_id).first()
        if not session:
            raise NotFoundError("Booking session not found.")

        SessionService.verify_consent(session)

        now = datetime.now(timezone.utc)

        # Check existing active challenge and resend cooldown
        active_challenge = db.query(OtpChallenge).filter(
            OtpChallenge.session_id == session_id,
            OtpChallenge.destination_mobile == mobile,
            OtpChallenge.is_verified == False,
        ).order_by(OtpChallenge.created_at.desc()).first()

        if active_challenge and to_utc(active_challenge.resend_available_at) > now:
            wait_seconds = int((to_utc(active_challenge.resend_available_at) - now).total_seconds())
            raise RateLimitedError(f"Please wait {wait_seconds} seconds before requesting a new OTP.")

        # Invalidate previous unverified challenges
        if active_challenge:
            active_challenge.attempts_count = active_challenge.max_attempts  # expire it

        # Generate fresh OTP and salt
        plain_otp = generate_secure_otp(6)
        salt_secret = secrets.token_hex(16)
        otp_hash = hash_otp_code(plain_otp, salt_secret)

        challenge = OtpChallenge(
            clinic_id=session.clinic_id,
            session_id=session.id,
            destination_mobile=mobile,
            otp_code_hash=otp_hash,
            salt_secret=salt_secret,
            expires_at=now + timedelta(minutes=settings.OTP_EXPIRE_MINUTES),
            attempts_count=0,
            max_attempts=settings.OTP_MAX_ATTEMPTS,
            resend_available_at=now + timedelta(seconds=settings.OTP_COOLDOWN_SECONDS),
        )
        db.add(challenge)
        
        session.patient_mobile = mobile
        if patient_name:
            session.patient_name = patient_name
        db.flush()

        # Send via adapter
        adapter = otp_adapter or DevOtpAdapter()
        adapter.send_otp(mobile, plain_otp)

        response = {
            "message": "OTP challenge dispatched successfully.",
            "destination": f"***-***-{mobile[-4:]}",
            "expires_in_seconds": settings.OTP_EXPIRE_MINUTES * 60,
            "resend_cooldown_seconds": settings.OTP_COOLDOWN_SECONDS,
        }
        # In demo development mode, include debug code only if configured
        if settings.DEMO_SHOW_OTP and settings.ENABLE_DEMO_MODE:
            response["_debug_demo_otp"] = plain_otp

        return response

    @staticmethod
    def verify_otp(
        db: Session,
        session_id: str,
        code: str,
    ) -> bool:
        session = db.query(BookingSession).filter(BookingSession.id == session_id).first()
        if not session:
            raise NotFoundError("Booking session not found.")

        now = datetime.now(timezone.utc)

        challenge = db.query(OtpChallenge).filter(
            OtpChallenge.session_id == session_id,
            OtpChallenge.is_verified == False,
        ).order_by(OtpChallenge.created_at.desc()).with_for_update().first()

        if not challenge:
            raise NotFoundError("No active OTP challenge found. Please request a new code.")

        if to_utc(challenge.expires_at) < now:
            raise OtpExpiredError()

        if challenge.attempts_count >= challenge.max_attempts:
            raise OtpAttemptsExceededError()

        # Atomic increment of attempt count
        challenge.attempts_count += 1
        db.flush()

        is_valid = verify_otp_code(code.strip(), challenge.otp_code_hash, challenge.salt_secret)
        if not is_valid:
            remaining = challenge.max_attempts - challenge.attempts_count
            if remaining <= 0:
                raise OtpAttemptsExceededError()
            raise AstrixError(
                code="INVALID_OTP",
                message=f"Incorrect OTP. {remaining} attempt(s) remaining.",
                status_code=400,
            )

        # Mark challenge verified
        challenge.is_verified = True
        challenge.verified_at = now
        session.is_identity_verified = True

        # Find or create patient record for this clinic
        mobile = challenge.destination_mobile
        patient = db.query(Patient).filter(
            Patient.clinic_id == session.clinic_id,
            Patient.mobile == mobile,
        ).first()

        if not patient:
            patient = Patient(
                clinic_id=session.clinic_id,
                full_name=session.patient_name or "Patient",
                mobile=mobile,
            )
            db.add(patient)
            db.flush()

        # Ensure contact point is recorded and marked verified
        contact = db.query(PatientContactPoint).filter(
            PatientContactPoint.patient_id == patient.id,
            PatientContactPoint.contact_type == "phone",
            PatientContactPoint.value == mobile,
        ).first()

        if not contact:
            contact = PatientContactPoint(
                clinic_id=session.clinic_id,
                patient_id=patient.id,
                contact_type="phone",
                value=mobile,
                is_verified=True,
                verified_at=now,
            )
            db.add(contact)
        else:
            contact.is_verified = True
            contact.verified_at = now

        session.patient_id = patient.id
        db.flush()

        # Transition session to IDENTITY_VERIFIED if currently HELD or CONSENTED
        if session.state in ["HELD", "CONSENTED", "OPTIONS_PRESENTED"]:
            SessionService.transition_state(db, session, "IDENTITY_VERIFIED", reason="Mobile identity verified via OTP.")

        return True
