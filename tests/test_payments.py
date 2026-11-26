"""Payment and Webhook Reconciliation Tests"""
import hashlib
import hmac
import json
from datetime import datetime, timedelta, timezone
import pytest

from backend.app.adapters.payments.base import RazorpayAdapter
from backend.app.core.config import settings
from backend.app.core.errors import PaymentVerificationFailedError
from backend.app.db.models.sessions import BookingSession
from backend.app.services.booking.session_service import SessionService
from backend.app.services.identity.otp_service import OtpService
from backend.app.services.payments.payment_service import PaymentService
from backend.app.services.reservations.reservation_service import ReservationService


def test_invalid_signature_rejected(db):
    session = SessionService.create_session(db, clinic_id="test_clinic_1")
    SessionService.record_consent(db, session_id=session.id)
    session.is_identity_verified = True

    # Acquire hold
    hold = ReservationService.acquire_hold(
        db=db,
        clinic_id="test_clinic_1",
        session_id=session.id,
        doctor_id="doc_1",
        service_id="srv_1",
        start_time=datetime(2026, 12, 3, 10, 0, tzinfo=timezone.utc),
        end_time=datetime(2026, 12, 3, 10, 30, tzinfo=timezone.utc),
    )
    # Create order
    order_info = PaymentService.create_payment_order(db, session_id=session.id)

    # Attempt verification with bogus signature
    with pytest.raises(PaymentVerificationFailedError):
        PaymentService.verify_and_confirm(
            db=db,
            session_id=session.id,
            razorpay_order_id=order_info["order_id"],
            razorpay_payment_id="pay_bogus_12345",
            razorpay_signature="invalid_signature_hash",
        )


def test_valid_signature_and_confirmation(db):
    session = SessionService.create_session(db, clinic_id="test_clinic_1")
    SessionService.record_consent(db, session_id=session.id)
    session.is_identity_verified = True
    session.patient_name = "Test Patient"

    hold = ReservationService.acquire_hold(
        db=db,
        clinic_id="test_clinic_1",
        session_id=session.id,
        doctor_id="doc_1",
        service_id="srv_1",
        start_time=datetime(2026, 12, 3, 11, 0, tzinfo=timezone.utc),
        end_time=datetime(2026, 12, 3, 11, 30, tzinfo=timezone.utc),
    )
    order_info = PaymentService.create_payment_order(db, session_id=session.id)
    order_id = order_info["order_id"]
    payment_id = "pay_valid_998877"

    # Compute valid Razorpay HMAC-SHA256 signature
    msg = f"{order_id}|{payment_id}".encode("utf-8")
    valid_sig = hmac.new(settings.RAZORPAY_KEY_SECRET.encode("utf-8"), msg, hashlib.sha256).hexdigest()

    appointment = PaymentService.verify_and_confirm(
        db=db,
        session_id=session.id,
        razorpay_order_id=order_id,
        razorpay_payment_id=payment_id,
        razorpay_signature=valid_sig,
    )
    assert appointment.status == "CONFIRMED"
    assert appointment.fee_minor == 50000
    assert session.state == "CONFIRMED"


def test_webhook_deduplication(db):
    event_payload = {
        "event_id": "evt_test_dedup_001",
        "event": "payment.captured",
        "payload": {
            "payment": {
                "entity": {
                    "id": "pay_test_001",
                    "order_id": "order_nonexistent",
                }
            }
        }
    }
    raw_bytes = json.dumps(event_payload).encode("utf-8")
    valid_sig = hmac.new(settings.RAZORPAY_WEBHOOK_SECRET.encode("utf-8"), raw_bytes, hashlib.sha256).hexdigest()

    # First delivery
    res1 = PaymentService.process_razorpay_webhook(db, raw_body=raw_bytes, signature_header=valid_sig)
    assert res1["status"] in ["processed", "error"]

    # Duplicate delivery with same event_id
    res2 = PaymentService.process_razorpay_webhook(db, raw_body=raw_bytes, signature_header=valid_sig)
    assert res2["status"] == "ignored"
    assert res2["reason"] == "duplicate_event"
