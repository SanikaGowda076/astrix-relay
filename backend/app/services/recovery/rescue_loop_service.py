"""Doctor Unavailability Rescue Loop Service
Handles unexpected doctor absences by proactively finding approved alternatives,
generating recovery offers, and executing safe rescheduling only upon patient approval.
"""
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session

from backend.app.adapters.clinics.base import BaseClinicAdapter
from backend.app.core.errors import NotFoundError, PreferenceApprovalRequiredError
from backend.app.db.models.appointments import Appointment, RecoveryOffer
from backend.app.db.models.audit import AuditEvent, StaffReviewTask
from backend.app.db.models.catalog import Doctor
from backend.app.db.models.schedules import ScheduleException
from backend.app.services.policies.policy_service import PolicyService
from backend.app.services.scheduling.availability_service import AvailabilityService


def to_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


class RescueLoopService:
    @staticmethod
    def declare_doctor_unavailability(
        db: Session,
        clinic_id: str,
        doctor_id: str,
        start_datetime: datetime,
        end_datetime: datetime,
        reason: str = "Doctor emergency leave",
        clinic_adapter: Optional[BaseClinicAdapter] = None,
    ) -> Dict[str, Any]:
        """Creates schedule exception, finds impacted appointments, and generates recovery offers."""
        # 1. Record schedule exception
        exception = ScheduleException(
            clinic_id=clinic_id,
            doctor_id=doctor_id,
            exception_type="emergency",
            start_datetime=start_datetime,
            end_datetime=end_datetime,
            reason=reason,
        )
        db.add(exception)

        # 2. Identify affected confirmed/rescheduled appointments
        impacted_appointments = db.query(Appointment).filter(
            Appointment.clinic_id == clinic_id,
            Appointment.doctor_id == doctor_id,
            Appointment.status.in_(["CONFIRMED", "RESCHEDULED"]),
            Appointment.start_time < end_datetime,
            Appointment.end_time > start_datetime,
        ).all()

        offers_generated = []

        # Find eligible replacement doctors for this clinic
        replacement_doctors = db.query(Doctor).filter(
            Doctor.clinic_id == clinic_id,
            Doctor.id != doctor_id,
            Doctor.is_active == True,
        ).all()

        now = datetime.now(timezone.utc)

        for apt in impacted_appointments:
            # Audit the disruption on this appointment
            audit = AuditEvent(
                clinic_id=clinic_id,
                actor_type="system",
                actor_id=str(apt.id),
                event_type="DOCTOR_UNAVAILABILITY_DISRUPTION",
                details=f"Doctor {doctor_id} unavailable. Reason: {reason}",
            )
            db.add(audit)

            # Search for nearest valid alternative on same date or next day
            apt_date = apt.start_time.date()
            candidate_slots = []
            for alt_doc in replacement_doctors:
                slots = AvailabilityService.get_available_slots(
                    db=db,
                    clinic_id=clinic_id,
                    service_id=apt.service_id,
                    target_date=apt_date,
                    doctor_id=alt_doc.id,
                    clinic_adapter=clinic_adapter,
                )
                if slots:
                    candidate_slots.extend(slots)
                    break

            if candidate_slots:
                best_slot = candidate_slots[0]
                offer = RecoveryOffer(
                    clinic_id=clinic_id,
                    appointment_id=apt.id,
                    alternative_doctor_id=best_slot["doctor_id"],
                    alternative_service_id=apt.service_id,
                    proposed_start_time=datetime.fromisoformat(best_slot["start_time"]),
                    proposed_end_time=datetime.fromisoformat(best_slot["end_time"]),
                    fee_difference_minor=0,  # Never silently increase fees for doctor disruption!
                    status="OFFERED",
                    expires_at=now + timedelta(hours=24),
                )
                db.add(offer)
                offers_generated.append(offer)
            else:
                # No immediate automated alternative found: escalate to staff review
                review = StaffReviewTask(
                    clinic_id=clinic_id,
                    task_type="doctor_disruption_unresolved",
                    appointment_id=apt.id,
                    reason=f"Doctor disruption: no automated slot found for appointment {apt.public_id}",
                    status="OPEN",
                )
                db.add(review)

        db.flush()
        return {
            "doctor_id": doctor_id,
            "impacted_count": len(impacted_appointments),
            "offers_generated_count": len(offers_generated),
        }

    @staticmethod
    def accept_recovery_offer(
        db: Session,
        offer_id: str,
        clinic_adapter: Optional[BaseClinicAdapter] = None,
    ) -> Appointment:
        """Patient accepts recovery offer -> executes safe rescheduling."""
        offer = db.query(RecoveryOffer).filter(
            RecoveryOffer.id == offer_id,
            RecoveryOffer.status == "OFFERED",
        ).with_for_update().first()

        if not offer:
            raise NotFoundError("Recovery offer not found or no longer active.")

        now = datetime.now(timezone.utc)
        if to_utc(offer.expires_at) < now:
            offer.status = "EXPIRED"
            db.flush()
            raise PreferenceApprovalRequiredError("Recovery offer has expired.")

        appointment = db.query(Appointment).filter(Appointment.id == offer.appointment_id).first()
        if not appointment:
            raise NotFoundError("Associated appointment not found.")

        # Generate slot token for the replacement slot
        slot_token = AvailabilityService.generate_slot_token(
            clinic_id=appointment.clinic_id,
            doctor_id=offer.alternative_doctor_id,
            service_id=offer.alternative_service_id,
            start_time=offer.proposed_start_time,
            end_time=offer.proposed_end_time,
            fee_minor=appointment.fee_minor,
            currency=appointment.currency,
        )

        updated_apt = PolicyService.execute_reschedule(
            db=db,
            appointment_public_id=appointment.public_id,
            new_slot_token=slot_token,
            clinic_adapter=clinic_adapter,
        )

        offer.status = "ACCEPTED"
        db.flush()
        return updated_apt
