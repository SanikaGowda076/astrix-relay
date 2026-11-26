"""Payment Service
Manages order generation, signature verification, webhook deduplication,
late payment recovery, and clinic appointment confirmation.
"""
import hashlib
import json
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional
from sqlalchemy.orm import Session

from backend.app.adapters.clinics.base import BaseClinicAdapter, ClinicBookingRequest
from backend.app.adapters.payments.base import BasePaymentAdapter, RazorpayAdapter
from backend.app.core.config import settings
from backend.app.core.errors import (
    AstrixError,
    ExternalOutcomeUnknownError,
    HoldExpiredError,
    NotFoundError,
    PaymentAmountMismatchError,
    PaymentVerificationFailedError,
    SlotUnavailableError,
    VerificationRequiredError,
)
from backend.app.db.models.appointments import Appointment
from backend.app.db.models.audit import AuditEvent, StaffReviewTask
from backend.app.db.models.catalog import Doctor, Service
from backend.app.db.models.connectors import ConnectorOperationAttempt
from backend.app.db.models.jobs import WebhookEvent
from backend.app.db.models.patients import Patient
from backend.app.db.models.payments import Payment, PaymentOrder
from backend.app.db.models.reservations import Reservation
from backend.app.db.models.sessions import BookingSession
from backend.app.services.booking.session_service import SessionService
from backend.app.services.reservations.reservation_service import ReservationService


def to_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


class PaymentService:
    @staticmethod
    def create_payment_order(
        db: Session,
        session_id: str,
        payment_adapter: Optional[BasePaymentAdapter] = None,
    ) -> Dict[str, Any]:
        session = db.query(BookingSession).filter(BookingSession.id == session_id).first()
        if not session:
            raise NotFoundError("Booking session not found.")

        SessionService.verify_consent(session)
        SessionService.verify_identity_status(session)

        if not session.current_reservation_id:
            raise SlotUnavailableError("No active slot hold exists for this session.")

        reservation = db.query(Reservation).filter(Reservation.id == session.current_reservation_id).first()
        if not reservation or reservation.status != "HELD":
            raise HoldExpiredError("Reservation hold is not active.")

        now = datetime.now(timezone.utc)
        if to_utc(reservation.hold_expires_at) < now:
            reservation.status = "EXPIRED"
            db.flush()
            SessionService.transition_state(db, session, "HOLD_EXPIRED", reason="Hold expired before payment order creation.")
            raise HoldExpiredError()

        service = db.query(Service).filter(Service.id == reservation.service_id).first()
        amount_minor = service.price_minor
        currency = service.currency

        adapter = payment_adapter or RazorpayAdapter()
        receipt = f"rcpt_{session.public_id}"
        order_data = adapter.create_order(
            amount_minor=amount_minor,
            currency=currency,
            receipt=receipt,
            notes={"session_id": str(session.id), "clinic_id": str(session.clinic_id)},
        )

        payment_order = PaymentOrder(
            clinic_id=session.clinic_id,
            session_id=session.id,
            provider="razorpay",
            provider_order_id=order_data["id"],
            amount_minor=amount_minor,
            currency=currency,
            status="CREATED",
            expires_at=reservation.hold_expires_at,
        )
        db.add(payment_order)

        if session.state != "PAYMENT_PENDING":
            SessionService.transition_state(db, session, "PAYMENT_PENDING", reason="Payment order created.")

        return {
            "order_id": order_data["id"],
            "amount_minor": amount_minor,
            "currency": currency,
            "key_id": settings.RAZORPAY_KEY_ID,
            "receipt": receipt,
            "expires_at": reservation.hold_expires_at.isoformat(),
        }

    @staticmethod
    def verify_and_confirm(
        db: Session,
        session_id: str,
        razorpay_order_id: str,
        razorpay_payment_id: str,
        razorpay_signature: str,
        payment_adapter: Optional[BasePaymentAdapter] = None,
        clinic_adapter: Optional[BaseClinicAdapter] = None,
    ) -> Appointment:
        session = db.query(BookingSession).filter(BookingSession.id == session_id).first()
        if not session:
            raise NotFoundError("Booking session not found.")

        # 1. Verify cryptographic signature
        adapter = payment_adapter or RazorpayAdapter()
        is_valid = adapter.verify_payment_signature(razorpay_order_id, razorpay_payment_id, razorpay_signature)
        if not is_valid:
            raise PaymentVerificationFailedError("Invalid Razorpay payment signature.")

        # 2. Check payment order in DB
        payment_order = db.query(PaymentOrder).filter(
            PaymentOrder.session_id == session_id,
            PaymentOrder.provider_order_id == razorpay_order_id,
        ).first()
        if not payment_order:
            raise NotFoundError("Matching payment order not found.")

        # 3. Create or fetch verified Payment record
        payment = db.query(Payment).filter(
            Payment.provider_order_id == razorpay_order_id,
        ).first()

        now = datetime.now(timezone.utc)
        if not payment:
            payment = Payment(
                clinic_id=session.clinic_id,
                session_id=session.id,
                provider="razorpay",
                provider_order_id=razorpay_order_id,
                provider_payment_id=razorpay_payment_id,
                amount_minor=payment_order.amount_minor,
                currency=payment_order.currency,
                status="CAPTURED",
                signature=razorpay_signature,
            )
            db.add(payment)
            db.flush()

        session.current_payment_id = payment.id

        # 4. Check Reservation hold status (Late payment detection)
        reservation = db.query(Reservation).filter(Reservation.id == session.current_reservation_id).first()
        is_hold_expired = not reservation or reservation.status != "HELD" or to_utc(reservation.hold_expires_at) < now

        if is_hold_expired:
            # Payment captured after hold expired! Attempt safe re-acquisition:
            SessionService.transition_state(db, session, "PAID_UNCONFIRMED", reason="Payment captured after hold expired.")
            try:
                # Try reacquiring the same slot
                reacquired_hold = ReservationService.acquire_hold(
                    db=db,
                    clinic_id=session.clinic_id,
                    session_id=session.id,
                    doctor_id=reservation.doctor_id,
                    service_id=reservation.service_id,
                    start_time=reservation.start_time,
                    end_time=reservation.end_time,
                    hold_duration_minutes=15,
                )
                reservation = reacquired_hold
            except SlotUnavailableError:
                # The slot was taken by someone else!
                SessionService.transition_state(db, session, "RECOVERY_REQUIRED", reason="Original slot unavailable after late payment.")
                # Create staff review task
                review_task = StaffReviewTask(
                    clinic_id=session.clinic_id,
                    task_type="paid_slot_lost",
                    session_id=session.id,
                    payment_id=payment.id,
                    reason=f"Patient paid but slot was taken during delay. Payment ID: {razorpay_payment_id}",
                    status="OPEN",
                )
                db.add(review_task)
                db.flush()
                raise AstrixError(
                    code="LATE_PAYMENT_SLOT_UNAVAILABLE",
                    message="Payment was captured, but the requested slot is no longer available. Recovery alternatives or refund initiated.",
                    status_code=409,
                    details={"session_id": str(session.id), "payment_id": payment.public_id},
                )

        # 5. Confirm local reservation occupancy
        ReservationService.confirm_reservation(db, clinic_id=session.clinic_id, reservation_id=reservation.id)

        # 6. Call clinic adapter to confirm booking in clinic system
        SessionService.transition_state(db, session, "BACKEND_CONFIRMING", reason="Confirming with clinic integration.")
        
        doctor = db.query(Doctor).filter(Doctor.id == reservation.doctor_id).first()
        service = db.query(Service).filter(Service.id == reservation.service_id).first()
        patient = db.query(Patient).filter(Patient.id == session.patient_id).first()

        client_reference = f"astrix_ref_{session.public_id}"
        
        # Persist connector attempt audit before dispatch
        attempt = ConnectorOperationAttempt(
            clinic_id=session.clinic_id,
            connector_type="clinic_adapter",
            operation="confirm_booking",
            client_reference=client_reference,
            status="ATTEMPTED",
            request_payload=json.dumps({"session_id": str(session.id), "doctor_id": str(doctor.id), "start": reservation.start_time.isoformat()}),
        )
        db.add(attempt)
        db.flush()

        external_booking_id = f"ext_{session.public_id}"
        if clinic_adapter:
            try:
                booking_result = clinic_adapter.confirm_booking(
                    ClinicBookingRequest(
                        client_reference=client_reference,
                        patient_id=patient.public_id if patient else "pat_unknown",
                        patient_name=patient.full_name if patient else "Patient",
                        patient_mobile=patient.mobile if patient else "0000000000",
                        doctor_id=doctor.public_id if doctor else "doc_unknown",
                        service_id=service.public_id if service else "srv_unknown",
                        start_time=reservation.start_time,
                        end_time=reservation.end_time,
                        fee_minor=payment.amount_minor,
                        currency=payment.currency,
                        notes=session.notes,
                    )
                )
                external_booking_id = booking_result.external_booking_id
                attempt.status = "SUCCEEDED"
                attempt.response_payload = json.dumps(booking_result.details or {})
                db.flush()
            except ExternalOutcomeUnknownError:
                attempt.status = "UNCERTAIN"
                # Reconcile immediately by client reference
                reconciled = clinic_adapter.find_booking_by_client_reference(client_reference)
                if reconciled:
                    external_booking_id = reconciled.external_booking_id
                    attempt.status = "SUCCEEDED"
                else:
                    # Uncertainty persists -> escalate to staff review, do NOT refund prematurely
                    task = StaffReviewTask(
                        clinic_id=session.clinic_id,
                        task_type="external_write_uncertain",
                        session_id=session.id,
                        payment_id=payment.id,
                        reason=f"Clinic write timed out. Client reference: {client_reference}",
                        status="OPEN",
                    )
                    db.add(task)
                    SessionService.transition_state(db, session, "STAFF_REVIEW_REQUIRED", reason="External clinic write uncertain.")
                    db.flush()
                    raise ExternalOutcomeUnknownError("Clinic confirmation timed out. Staff review task created.")
            except Exception as exc:
                attempt.status = "FAILED"
                attempt.error_message = str(exc)
                db.flush()
                SessionService.transition_state(db, session, "STAFF_REVIEW_REQUIRED", reason="Clinic integration failed.")
                raise AstrixError(code="CLINIC_CONFIRMATION_FAILED", message=f"Failed to confirm with clinic: {exc}", status_code=502)

        # 7. Create Appointment record
        cancellation_policy = {
            "cutoff_hours": 24,
            "refund_percentage": 100,
            "policy_text": "Free cancellation up to 24 hours prior to appointment.",
            "accepted_at": now.isoformat(),
        }

        appointment = Appointment(
            clinic_id=session.clinic_id,
            patient_id=session.patient_id,
            doctor_id=reservation.doctor_id,
            service_id=reservation.service_id,
            reservation_id=reservation.id,
            status="CONFIRMED",
            start_time=reservation.start_time,
            end_time=reservation.end_time,
            fee_minor=payment.amount_minor,
            currency=payment.currency,
            external_reference=client_reference,
            external_calendar_id=external_booking_id,
            cancellation_policy_snapshot=json.dumps(cancellation_policy),
        )
        db.add(appointment)
        db.flush()

        payment.appointment_id = appointment.id
        SessionService.transition_state(db, session, "CONFIRMED", reason="Appointment confirmed successfully.")
        db.flush()
        return appointment

    @staticmethod
    def process_razorpay_webhook(
        db: Session,
        raw_body: bytes,
        signature_header: str,
        payment_adapter: Optional[BasePaymentAdapter] = None,
        clinic_adapter: Optional[BaseClinicAdapter] = None,
    ) -> Dict[str, Any]:
        """Durable, idempotent webhook handler with raw body signature verification."""
        adapter = payment_adapter or RazorpayAdapter()
        if not adapter.verify_webhook_signature(raw_body, signature_header):
            raise PaymentVerificationFailedError("Invalid Razorpay webhook signature.")

        payload = json.loads(raw_body.decode("utf-8"))
        event_id = payload.get("event_id") or hashlib.sha256(raw_body).hexdigest()
        event_type = payload.get("event", "unknown")

        # Deduplicate event
        existing_event = db.query(WebhookEvent).filter(
            WebhookEvent.provider == "razorpay",
            WebhookEvent.event_id == event_id,
        ).first()

        if existing_event:
            return {"status": "ignored", "reason": "duplicate_event"}

        webhook_event = WebhookEvent(
            provider="razorpay",
            event_id=event_id,
            event_type=event_type,
            payload=raw_body.decode("utf-8"),
            status="RECEIVED",
        )
        db.add(webhook_event)
        db.flush()

        # Handle payment.captured
        if event_type == "payment.captured":
            payment_entity = payload.get("payload", {}).get("payment", {}).get("entity", {})
            order_id = payment_entity.get("order_id")
            payment_id = payment_entity.get("id")

            if order_id:
                payment_order = db.query(PaymentOrder).filter(PaymentOrder.provider_order_id == order_id).first()
                if payment_order:
                    session = db.query(BookingSession).filter(BookingSession.id == payment_order.session_id).first()
                    if session and session.state not in ["CONFIRMED", "CANCELLED"]:
                        # Synthesize signature for captured webhook validation
                        msg = f"{order_id}|{payment_id}".encode("utf-8")
                        valid_sig = hmac.new(settings.RAZORPAY_KEY_SECRET.encode("utf-8"), msg, hashlib.sha256).hexdigest()
                        try:
                            PaymentService.verify_and_confirm(
                                db=db,
                                session_id=session.id,
                                razorpay_order_id=order_id,
                                razorpay_payment_id=payment_id,
                                razorpay_signature=valid_sig,
                                payment_adapter=adapter,
                                clinic_adapter=clinic_adapter,
                            )
                        except Exception as exc:
                            webhook_event.status = "FAILED"
                            webhook_event.error_message = str(exc)
                            db.flush()
                            return {"status": "error", "message": str(exc)}

        webhook_event.status = "PROCESSED"
        db.flush()
        return {"status": "processed", "event_id": event_id}
