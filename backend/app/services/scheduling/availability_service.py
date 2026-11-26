"""Availability Service
Computes real clinic slot availability taking into account schedules, leave,
existing holds, and clinic adapter busy intervals.
"""
from datetime import date, datetime, time, timedelta, timezone
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session
import jwt

from backend.app.adapters.clinics.base import BaseClinicAdapter, BusyInterval
from backend.app.core.config import settings
from backend.app.core.errors import AstrixError
from backend.app.db.models.catalog import Doctor, DoctorService, Service
from backend.app.db.models.clinics import Clinic
from backend.app.db.models.reservations import Reservation
from backend.app.db.models.schedules import ScheduleException, ScheduleRule
from backend.app.services.reservations.reservation_service import ReservationService


class AvailabilityService:
    @staticmethod
    def generate_slot_token(
        clinic_id: str,
        doctor_id: str,
        service_id: str,
        start_time: datetime,
        end_time: datetime,
        fee_minor: int,
        currency: str,
    ) -> str:
        """Issues an opaque, signed slot token to protect fee quote and duration from frontend tampering."""
        payload = {
            "cid": clinic_id,
            "doc": doctor_id,
            "srv": service_id,
            "st": start_time.isoformat(),
            "et": end_time.isoformat(),
            "fee": fee_minor,
            "cur": currency,
            "exp": datetime.now(timezone.utc) + timedelta(minutes=30),
        }
        return jwt.encode(payload, settings.SECRET_KEY, algorithm="HS256")

    @staticmethod
    def verify_slot_token(slot_token: str) -> Dict[str, Any]:
        """Decodes and verifies a signed slot token."""
        try:
            return jwt.decode(slot_token, settings.SECRET_KEY, algorithms=["HS256"])
        except jwt.PyJWTError:
            raise AstrixError(code="INVALID_SLOT_TOKEN", message="The selected slot token is invalid or expired.", status_code=400)

    @staticmethod
    def get_available_slots(
        db: Session,
        clinic_id: str,
        service_id: str,
        target_date: date,
        doctor_id: Optional[str] = None,
        clinic_adapter: Optional[BaseClinicAdapter] = None,
    ) -> List[Dict[str, Any]]:
        """Calculates valid available slots for the given clinic, service, and date."""
        # 1. Fetch clinic and service
        clinic = db.query(Clinic).filter(Clinic.id == clinic_id, Clinic.is_active == True).first()
        if not clinic:
            return []

        service = db.query(Service).filter(Service.id == service_id, Service.clinic_id == clinic_id, Service.is_active == True).first()
        if not service:
            return []

        # 2. Identify candidate doctors eligible for this service
        doc_query = db.query(Doctor).filter(Doctor.clinic_id == clinic_id, Doctor.is_active == True)
        if doctor_id:
            doc_query = doc_query.filter(Doctor.id == doctor_id)
        candidate_doctors = doc_query.all()

        available_slots = []
        day_of_week = target_date.weekday()  # 0=Monday, 6=Sunday

        # Expire stale holds first
        ReservationService.expire_stale_holds(db, clinic_id=clinic_id)

        for doc in candidate_doctors:
            # Check eligibility in DoctorService
            doc_service = db.query(DoctorService).filter(
                DoctorService.doctor_id == doc.id,
                DoctorService.service_id == service.id,
            ).first()
            if not doc_service and len(doc.doctor_services) > 0:
                # If specific assignments exist and this service is not linked, skip
                continue

            duration = (doc_service.custom_duration_minutes if doc_service and doc_service.custom_duration_minutes else service.duration_minutes)
            price_minor = (doc_service.custom_price_minor if doc_service and doc_service.custom_price_minor else service.price_minor)

            # Check working rules for this day
            rules = db.query(ScheduleRule).filter(
                ScheduleRule.doctor_id == doc.id,
                ScheduleRule.day_of_week == day_of_week,
                ScheduleRule.is_active == True,
            ).all()
            if not rules:
                continue

            # Check schedule exceptions (e.g. leave, holiday) for target date
            day_start = datetime.combine(target_date, time(0, 0), tzinfo=timezone.utc)
            day_end = datetime.combine(target_date, time(23, 59, 59), tzinfo=timezone.utc)
            exceptions = db.query(ScheduleException).filter(
                ScheduleException.doctor_id == doc.id,
                ScheduleException.is_active == True,
                ScheduleException.start_datetime <= day_end,
                ScheduleException.end_datetime >= day_start,
            ).all()

            # Check local database reservations and active holds
            active_reservations = db.query(Reservation).filter(
                Reservation.doctor_id == doc.id,
                Reservation.status.in_(["HELD", "CONFIRMED"]),
                Reservation.buffer_start_time <= day_end,
                Reservation.buffer_end_time >= day_start,
            ).all()

            # Query clinic adapter for external busy intervals if available
            adapter_busy: List[BusyInterval] = []
            if clinic_adapter:
                try:
                    adapter_busy = clinic_adapter.get_busy_intervals(
                        doctor_id=doc.public_id,
                        start_time=day_start,
                        end_time=day_end,
                    )
                except Exception:
                    adapter_busy = []

            # Generate slots inside rule windows
            for rule in rules:
                start_h, start_m = map(int, rule.start_time.split(":"))
                end_h, end_m = map(int, rule.end_time.split(":"))
                current_slot_start = datetime.combine(target_date, time(start_h, start_m), tzinfo=timezone.utc)
                window_end = datetime.combine(target_date, time(end_h, end_m), tzinfo=timezone.utc)

                slot_delta = timedelta(minutes=duration)
                buf_before = timedelta(minutes=service.buffer_before_minutes)
                buf_after = timedelta(minutes=service.buffer_after_minutes)

                while current_slot_start + slot_delta <= window_end:
                    current_slot_end = current_slot_start + slot_delta
                    buf_start = current_slot_start - buf_before
                    buf_end = current_slot_end + buf_after

                    # Check exception collision
                    is_blocked = False
                    for ex in exceptions:
                        if ex.start_datetime < buf_end and ex.end_datetime > buf_start:
                            is_blocked = True
                            break

                    # Check local reservation collision
                    if not is_blocked:
                        for res in active_reservations:
                            if res.buffer_start_time < buf_end and res.buffer_end_time > buf_start:
                                is_blocked = True
                                break

                    # Check external adapter busy collision
                    if not is_blocked:
                        for b in adapter_busy:
                            if b.start_time < buf_end and b.end_time > buf_start:
                                is_blocked = True
                                break

                    if not is_blocked:
                        slot_token = AvailabilityService.generate_slot_token(
                            clinic_id=clinic.id,
                            doctor_id=doc.id,
                            service_id=service.id,
                            start_time=current_slot_start,
                            end_time=current_slot_end,
                            fee_minor=price_minor,
                            currency=service.currency,
                        )
                        available_slots.append({
                            "slot_token": slot_token,
                            "doctor_id": doc.id,
                            "doctor_name": doc.name,
                            "doctor_public_id": doc.public_id,
                            "service_id": service.id,
                            "service_name": service.name,
                            "start_time": current_slot_start.isoformat(),
                            "end_time": current_slot_end.isoformat(),
                            "timezone": clinic.timezone,
                            "fee_minor": price_minor,
                            "currency": service.currency,
                        })

                    # Advance to next slot increment (using duration)
                    current_slot_start += slot_delta

        return available_slots
