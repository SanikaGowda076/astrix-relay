"""Cancellation, Refund, and Rescheduling Policies and Sagas"""
import json
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional
from sqlalchemy.orm import Session

from backend.app.adapters.clinics.base import BaseClinicAdapter
from backend.app.adapters.payments.base import BasePaymentAdapter, RazorpayAdapter
from backend.app.core.errors import (
    AstrixError,
    NotFoundError,
    RescheduleRequiresReviewError,
    SlotUnavailableError,
)
from backend.app.db.models.appointments import Appointment, AppointmentChangeRequest
from backend.app.db.models.audit import StaffReviewTask
from backend.app.db.models.catalog import Doctor, Service
from backend.app.db.models.payments import Payment, Refund
from backend.app.db.models.reservations import Reservation
from backend.app.services.reservations.reservation_service import ReservationService
from backend.app.services.scheduling.availability_service import AvailabilityService


def to_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


class PolicyService:
    @staticmethod
    def get_cancellation_quote(appointment: Appointment) -> Dict[str, Any]:
        """Calculates refund eligibility based on policy snapshot at booking time."""
        now = datetime.now(timezone.utc)
        policy = {}
        if appointment.cancellation_policy_snapshot:
            try:
                policy = json.loads(appointment.cancellation_policy_snapshot)
            except Exception:
                pass

        cutoff_hours = policy.get("cutoff_hours", 24)
        refund_pct = policy.get("refund_percentage", 100)

        # Check if cancellation is prior to cutoff
        hours_until_start = (to_utc(appointment.start_time) - now).total_seconds() / 3600.0

        if hours_until_start < cutoff_hours:
            # Late cancellation penalty
            refund_amount_minor = 0
            eligible_for_refund = False
            explanation = f"Cancellation requested less than {cutoff_hours}h before appointment. Non-refundable."
        else:
            refund_amount_minor = int(appointment.fee_minor * (refund_pct / 100.0))
            eligible_for_refund = True
            explanation = f"Eligible for {refund_pct}% refund ({refund_amount_minor / 100:.2f} {appointment.currency})."

        return {
            "appointment_public_id": appointment.public_id,
            "original_fee_minor": appointment.fee_minor,
            "refund_amount_minor": refund_amount_minor,
            "currency": appointment.currency,
            "eligible_for_refund": eligible_for_refund,
            "explanation": explanation,
        }

    @staticmethod
    def execute_cancellation(
        db: Session,
        appointment_public_id: str,
        reason: Optional[str] = None,
        clinic_adapter: Optional[BaseClinicAdapter] = None,
        payment_adapter: Optional[BasePaymentAdapter] = None,
    ) -> Dict[str, Any]:
        """Atomically cancels appointment, frees reservation, and initiates refund if eligible."""
        appointment = db.query(Appointment).filter(
            Appointment.public_id == appointment_public_id,
        ).with_for_update().first()

        if not appointment:
            raise NotFoundError("Appointment not found.")

        if appointment.status == "CANCELLED":
            return {"status": "already_cancelled", "appointment_public_id": appointment_public_id}

        quote = PolicyService.get_cancellation_quote(appointment)
        now = datetime.now(timezone.utc)

        # 1. Update appointment status
        appointment.status = "CANCELLED"

        # 2. Free local reservation occupancy
        reservation = db.query(Reservation).filter(Reservation.id == appointment.reservation_id).first()
        if reservation:
            reservation.status = "RELEASED"

        # 3. Notify clinic adapter
        if clinic_adapter and appointment.external_calendar_id:
            try:
                clinic_adapter.cancel_booking(appointment.external_calendar_id, reason=reason)
            except Exception:
                # Log warning, continue local cancellation
                pass

        # 4. Initiate refund if eligible
        refund_record = None
        if quote["eligible_for_refund"] and quote["refund_amount_minor"] > 0:
            payment = db.query(Payment).filter(Payment.appointment_id == appointment.id).first()
            if payment and payment.provider_payment_id:
                adapter = payment_adapter or RazorpayAdapter()
                refund_resp = adapter.refund_payment(
                    payment_id=payment.provider_payment_id,
                    amount_minor=quote["refund_amount_minor"],
                    reason=reason,
                )
                refund_record = Refund(
                    clinic_id=appointment.clinic_id,
                    payment_id=payment.id,
                    appointment_id=appointment.id,
                    provider_refund_id=refund_resp.get("id"),
                    amount_minor=quote["refund_amount_minor"],
                    currency=appointment.currency,
                    reason=reason or "Patient cancellation",
                    status="COMPLETED" if refund_resp.get("status") == "processed" else "PENDING",
                )
                db.add(refund_record)

        db.flush()
        return {
            "status": "cancelled",
            "appointment_public_id": appointment.public_id,
            "refund_amount_minor": quote["refund_amount_minor"],
            "refund_status": refund_record.status if refund_record else "NO_REFUND",
        }

    @staticmethod
    def get_reschedule_quote(
        db: Session,
        appointment_public_id: str,
        new_slot_token: str,
    ) -> Dict[str, Any]:
        appointment = db.query(Appointment).filter(Appointment.public_id == appointment_public_id).first()
        if not appointment:
            raise NotFoundError("Appointment not found.")

        token_data = AvailabilityService.verify_slot_token(new_slot_token)
        price_diff = token_data["fee"] - appointment.fee_minor

        return {
            "appointment_public_id": appointment.public_id,
            "current_start": appointment.start_time.isoformat(),
            "new_start": token_data["st"],
            "new_end": token_data["et"],
            "fee_difference_minor": price_diff,
            "currency": appointment.currency,
        }

    @staticmethod
    def execute_reschedule(
        db: Session,
        appointment_public_id: str,
        new_slot_token: str,
        clinic_adapter: Optional[BaseClinicAdapter] = None,
    ) -> Appointment:
        """Executes rescheduling saga with replacement hold and rollback protection."""
        appointment = db.query(Appointment).filter(
            Appointment.public_id == appointment_public_id,
        ).with_for_update().first()

        if not appointment:
            raise NotFoundError("Appointment not found.")

        token_data = AvailabilityService.verify_slot_token(new_slot_token)
        new_start = datetime.fromisoformat(token_data["st"])
        new_end = datetime.fromisoformat(token_data["et"])

        # 1. Acquire replacement reservation hold
        try:
            replacement_hold = ReservationService.acquire_hold(
                db=db,
                clinic_id=appointment.clinic_id,
                session_id=appointment.reservation.session_id if appointment.reservation else None,
                doctor_id=token_data["doc"],
                service_id=token_data["srv"],
                start_time=new_start,
                end_time=new_end,
                hold_duration_minutes=15,
            )
        except SlotUnavailableError:
            raise SlotUnavailableError("The requested replacement slot is no longer available.")

        # 2. Update external clinic appointment if adapter present
        if clinic_adapter and appointment.external_calendar_id:
            try:
                clinic_adapter.reschedule_booking(
                    booking_id=appointment.external_calendar_id,
                    new_start_time=new_start,
                    new_end_time=new_end,
                )
            except Exception as exc:
                # Rollback replacement hold and escalate to staff review
                replacement_hold.status = "RELEASED"
                review_task = StaffReviewTask(
                    clinic_id=appointment.clinic_id,
                    task_type="reschedule_conflict",
                    appointment_id=appointment.id,
                    reason=f"Clinic connector reschedule failed: {exc}",
                    status="OPEN",
                )
                db.add(review_task)
                db.flush()
                raise RescheduleRequiresReviewError("External clinic failed to reschedule. Escalated to staff review.")

        # 3. Release old reservation and confirm new reservation
        old_reservation = db.query(Reservation).filter(Reservation.id == appointment.reservation_id).first()
        if old_reservation:
            old_reservation.status = "RELEASED"

        replacement_hold.status = "CONFIRMED"
        appointment.reservation_id = replacement_hold.id
        appointment.start_time = new_start
        appointment.end_time = new_end
        appointment.doctor_id = token_data["doc"]
        appointment.service_id = token_data["srv"]
        appointment.status = "RESCHEDULED"
        db.flush()

        return appointment
