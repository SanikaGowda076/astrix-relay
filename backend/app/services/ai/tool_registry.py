"""Validated AI Agent Tool Registry
Executes safe tools using strictly server-derived context (tenant, session, consent, identity).
Model cannot choose arbitrary tenant IDs or bypass database/payment rules.
"""
from datetime import date, datetime, timezone
from typing import Any, Dict, Optional
from sqlalchemy.orm import Session

from backend.app.adapters.clinics.base import BaseClinicAdapter
from backend.app.adapters.payments.base import BasePaymentAdapter
from backend.app.core.errors import (
    AccessDeniedError,
    AstrixError,
    ConsentRequiredError,
    VerificationRequiredError,
)
from backend.app.db.models.appointments import Appointment
from backend.app.db.models.audit import AuditEvent, StaffReviewTask
from backend.app.db.models.catalog import Doctor, Service
from backend.app.db.models.payments import Payment
from backend.app.db.models.reservations import Reservation
from backend.app.db.models.sessions import BookingSession
from backend.app.services.booking.session_service import SessionService
from backend.app.services.identity.otp_service import OtpService
from backend.app.services.payments.payment_service import PaymentService
from backend.app.services.reservations.reservation_service import ReservationService
from backend.app.services.scheduling.availability_service import AvailabilityService


class ToolContext:
    def __init__(
        self,
        db: Session,
        clinic_id: str,
        session_id: str,
        clinic_adapter: Optional[BaseClinicAdapter] = None,
        payment_adapter: Optional[BasePaymentAdapter] = None,
    ):
        self.db = db
        self.clinic_id = clinic_id
        self.session_id = session_id
        self.clinic_adapter = clinic_adapter
        self.payment_adapter = payment_adapter


class ToolRegistry:
    @staticmethod
    def execute_tool(ctx: ToolContext, tool_name: str, arguments: Dict[str, Any]) -> Dict[str, Any]:
        """Dispatches to registered tool method after validating server context."""
        session = ctx.db.query(BookingSession).filter(
            BookingSession.id == ctx.session_id,
            BookingSession.clinic_id == ctx.clinic_id,
        ).first()

        if not session:
            raise AccessDeniedError("Invalid session context")

        # Record audit of tool invocation (no raw hidden chain-of-thought)
        audit = AuditEvent(
            clinic_id=ctx.clinic_id,
            actor_type="ai_tool",
            actor_id=str(session.id),
            event_type=f"TOOL_EXECUTE_{tool_name.upper()}",
            details=f"Arguments: {list(arguments.keys())}",
        )
        ctx.db.add(audit)
        ctx.db.flush()

        handler = getattr(ToolRegistry, f"tool_{tool_name}", None)
        if not handler:
            raise AstrixError(code="UNKNOWN_TOOL", message=f"Tool {tool_name} is not recognized.", status_code=400)

        return handler(ctx, session, arguments)

    @staticmethod
    def tool_search_slots(ctx: ToolContext, session: BookingSession, args: Dict[str, Any]) -> Dict[str, Any]:
        SessionService.verify_consent(session)
        service_id = args.get("service_id")
        target_date_str = args.get("date")
        doctor_id = args.get("doctor_id")

        if not service_id or not target_date_str:
            raise AstrixError(code="MISSING_ARGUMENTS", message="service_id and date are required.", status_code=400)

        parsed_date = date.fromisoformat(target_date_str)
        slots = AvailabilityService.get_available_slots(
            db=ctx.db,
            clinic_id=ctx.clinic_id,
            service_id=service_id,
            target_date=parsed_date,
            doctor_id=doctor_id,
            clinic_adapter=ctx.clinic_adapter,
        )
        return {"slots_count": len(slots), "slots": slots}

    @staticmethod
    def tool_create_hold(ctx: ToolContext, session: BookingSession, args: Dict[str, Any]) -> Dict[str, Any]:
        SessionService.verify_consent(session)
        slot_token = args.get("slot_token")
        if not slot_token:
            raise AstrixError(code="MISSING_ARGUMENTS", message="slot_token is required.", status_code=400)

        token_data = AvailabilityService.verify_slot_token(slot_token)
        if token_data["cid"] != ctx.clinic_id:
            raise AccessDeniedError("Slot token clinic does not match session clinic.")

        start_time = datetime.fromisoformat(token_data["st"])
        end_time = datetime.fromisoformat(token_data["et"])

        reservation = ReservationService.acquire_hold(
            db=ctx.db,
            clinic_id=ctx.clinic_id,
            session_id=session.id,
            doctor_id=token_data["doc"],
            service_id=token_data["srv"],
            start_time=start_time,
            end_time=end_time,
            hold_duration_minutes=15,
        )
        return {
            "hold_id": reservation.public_id,
            "status": reservation.status,
            "expires_at": reservation.hold_expires_at.isoformat(),
            "start_time": reservation.start_time.isoformat(),
            "end_time": reservation.end_time.isoformat(),
            "fee_minor": token_data["fee"],
            "currency": token_data["cur"],
        }

    @staticmethod
    def tool_request_otp(ctx: ToolContext, session: BookingSession, args: Dict[str, Any]) -> Dict[str, Any]:
        mobile = args.get("mobile")
        name = args.get("name")
        if not mobile:
            raise AstrixError(code="MISSING_ARGUMENTS", message="mobile number is required.", status_code=400)
        return OtpService.request_otp(ctx.db, session_id=session.id, mobile=mobile, patient_name=name)

    @staticmethod
    def tool_verify_otp(ctx: ToolContext, session: BookingSession, args: Dict[str, Any]) -> Dict[str, Any]:
        code = args.get("code")
        if not code:
            raise AstrixError(code="MISSING_ARGUMENTS", message="OTP code is required.", status_code=400)
        success = OtpService.verify_otp(ctx.db, session_id=session.id, code=code)
        return {"verified": success, "session_state": session.state}

    @staticmethod
    def tool_create_payment_order(ctx: ToolContext, session: BookingSession, args: Dict[str, Any]) -> Dict[str, Any]:
        return PaymentService.create_payment_order(ctx.db, session_id=session.id, payment_adapter=ctx.payment_adapter)

    @staticmethod
    def tool_get_payment_status(ctx: ToolContext, session: BookingSession, args: Dict[str, Any]) -> Dict[str, Any]:
        if not session.current_payment_id:
            return {"status": "NO_PAYMENT_INITIATED"}
        payment = ctx.db.query(Payment).filter(Payment.id == session.current_payment_id).first()
        if not payment:
            return {"status": "NOT_FOUND"}
        return {
            "payment_id": payment.public_id,
            "status": payment.status,
            "amount_minor": payment.amount_minor,
            "currency": payment.currency,
        }

    @staticmethod
    def tool_request_staff_handoff(ctx: ToolContext, session: BookingSession, args: Dict[str, Any]) -> Dict[str, Any]:
        reason = args.get("reason", "Patient requested human assistance.")
        task = StaffReviewTask(
            clinic_id=ctx.clinic_id,
            task_type="patient_staff_handoff",
            session_id=session.id,
            reason=reason,
            status="OPEN",
        )
        ctx.db.add(task)
        SessionService.transition_state(ctx.db, session, "STAFF_REVIEW_REQUIRED", reason=reason)
        return {"handoff_initiated": True, "task_id": task.id}
