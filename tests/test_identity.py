"""Identity Verification and OTP Tests"""
from datetime import datetime, timedelta, timezone
import pytest

from backend.app.core.errors import (
    AstrixError,
    OtpAttemptsExceededError,
    OtpExpiredError,
    RateLimitedError,
)
from backend.app.db.models.patients import Patient
from backend.app.services.booking.session_service import SessionService
from backend.app.services.identity.otp_service import OtpService


def test_otp_flow_and_resend_cooldown(db):
    session = SessionService.create_session(db, clinic_id="test_clinic_1")
    SessionService.record_consent(db, session_id=session.id)

    mobile = "+919876543210"
    # 1. Request OTP
    req1 = OtpService.request_otp(db, session_id=session.id, mobile=mobile, patient_name="Aarav Sharma")
    assert "expires_in_seconds" in req1

    # 2. Resend within cooldown must raise RateLimitedError
    with pytest.raises(RateLimitedError):
        OtpService.request_otp(db, session_id=session.id, mobile=mobile)


def test_wrong_otp_and_attempt_limits(db):
    session = SessionService.create_session(db, clinic_id="test_clinic_1")
    SessionService.record_consent(db, session_id=session.id)

    mobile = "+919876543211"
    req = OtpService.request_otp(db, session_id=session.id, mobile=mobile)

    # 1st wrong attempt
    with pytest.raises(AstrixError) as exc1:
        OtpService.verify_otp(db, session_id=session.id, code="000000")
    assert "2 attempt(s) remaining" in str(exc1.value)

    # 2nd wrong attempt
    with pytest.raises(AstrixError) as exc2:
        OtpService.verify_otp(db, session_id=session.id, code="000000")
    assert "1 attempt(s) remaining" in str(exc2.value)

    # 3rd wrong attempt -> attempts exceeded
    with pytest.raises(OtpAttemptsExceededError):
        OtpService.verify_otp(db, session_id=session.id, code="000000")


def test_shared_family_phone_number_isolation(db):
    """Shared phone numbers across family members are supported without globally corrupting distinct records."""
    # Member 1: Father
    session1 = SessionService.create_session(db, clinic_id="test_clinic_1")
    SessionService.record_consent(db, session_id=session1.id)
    req1 = OtpService.request_otp(db, session_id=session1.id, mobile="+919876599999", patient_name="Rajesh Kumar")
    OtpService.verify_otp(db, session_id=session1.id, code=req1["_debug_demo_otp"])

    # Member 2: Daughter using same family mobile in a distinct session
    session2 = SessionService.create_session(db, clinic_id="test_clinic_1")
    SessionService.record_consent(db, session_id=session2.id)
    req2 = OtpService.request_otp(db, session_id=session2.id, mobile="+919876599999", patient_name="Riya Kumar")
    OtpService.verify_otp(db, session_id=session2.id, code=req2["_debug_demo_otp"])

    assert session1.is_identity_verified is True
    assert session2.is_identity_verified is True
