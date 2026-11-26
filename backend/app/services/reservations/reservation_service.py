"""Reservation Service
Enforces atomic hold acquisition, buffer management, and conflict protection.
"""
from datetime import datetime, timedelta, timezone
from typing import Optional
from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.core.errors import HoldExpiredError, SlotUnavailableError
from backend.app.db.models.catalog import Doctor, Resource, Service
from backend.app.db.models.reservations import Reservation
from backend.app.db.models.sessions import BookingSession


def to_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


class ReservationService:
    @staticmethod
    def expire_stale_holds(db: Session, clinic_id: str, doctor_id: Optional[str] = None) -> int:
        """Transitions expired holds out of HELD state."""
        now = datetime.now(timezone.utc)
        query = db.query(Reservation).filter(
            Reservation.clinic_id == clinic_id,
            Reservation.status == "HELD",
            Reservation.hold_expires_at <= now,
        )
        if doctor_id:
            query = query.filter(Reservation.doctor_id == doctor_id)
        
        expired_count = 0
        for hold in query.all():
            hold.status = "EXPIRED"
            expired_count += 1
        if expired_count > 0:
            db.flush()
        return expired_count

    @staticmethod
    def acquire_hold(
        db: Session,
        clinic_id: str,
        session_id: str,
        doctor_id: str,
        service_id: str,
        start_time: datetime,
        end_time: datetime,
        resource_id: Optional[str] = None,
        hold_duration_minutes: int = 15,
    ) -> Reservation:
        """Transactionally acquires an exclusive slot hold protecting against concurrent race conditions."""
        # 1. Lock doctor row to serialize slot acquisition for this doctor
        doctor = db.query(Doctor).filter(Doctor.id == doctor_id, Doctor.clinic_id == clinic_id).with_for_update().first()
        if not doctor or not doctor.is_active:
            raise SlotUnavailableError("Doctor is not active or available.")

        service = db.query(Service).filter(Service.id == service_id, Service.clinic_id == clinic_id).first()
        if not service:
            raise SlotUnavailableError("Service not found.")

        # 2. Transition expired holds for this doctor to EXPIRED
        ReservationService.expire_stale_holds(db, clinic_id=clinic_id, doctor_id=doctor_id)

        # 3. Calculate buffer windows [buffer_start_time, buffer_end_time)
        buf_before = timedelta(minutes=service.buffer_before_minutes)
        buf_after = timedelta(minutes=service.buffer_after_minutes)
        buf_start = start_time - buf_before
        buf_end = end_time + buf_after

        # 4. Check for active occupancy overlaps
        # Two half-open intervals [A_start, A_end) and [B_start, B_end) overlap iff:
        # A_start < B_end and A_end > B_start
        conflict_query = db.query(Reservation).filter(
            Reservation.clinic_id == clinic_id,
            Reservation.doctor_id == doctor_id,
            Reservation.status.in_(["HELD", "CONFIRMED"]),
            Reservation.buffer_start_time < buf_end,
            Reservation.buffer_end_time > buf_start,
        )

        conflicting = conflict_query.first()
        if conflicting:
            raise SlotUnavailableError("This slot overlaps with an existing reservation or buffer.")

        # If an exclusive resource (e.g. dental chair) is specified, check resource conflict as well
        if resource_id:
            res_conflict = db.query(Reservation).filter(
                Reservation.clinic_id == clinic_id,
                Reservation.resource_id == resource_id,
                Reservation.status.in_(["HELD", "CONFIRMED"]),
                Reservation.buffer_start_time < buf_end,
                Reservation.buffer_end_time > buf_start,
            ).first()
            if res_conflict:
                raise SlotUnavailableError("Requested facility resource is occupied for this interval.")

        # 5. Insert new hold
        now = datetime.now(timezone.utc)
        hold_expires = now + timedelta(minutes=hold_duration_minutes)
        reservation = Reservation(
            clinic_id=clinic_id,
            session_id=session_id,
            doctor_id=doctor_id,
            service_id=service_id,
            resource_id=resource_id,
            start_time=start_time,
            end_time=end_time,
            buffer_start_time=buf_start,
            buffer_end_time=buf_end,
            status="HELD",
            hold_expires_at=hold_expires,
        )
        db.add(reservation)
        db.flush()

        # Update session link
        session = db.query(BookingSession).filter(BookingSession.id == session_id).first()
        if session:
            session.current_reservation_id = reservation.id
            session.state = "HELD"
            db.flush()

        return reservation

    @staticmethod
    def release_hold(db: Session, clinic_id: str, reservation_id: str) -> bool:
        """Explicitly releases an active hold."""
        reservation = db.query(Reservation).filter(
            Reservation.id == reservation_id,
            Reservation.clinic_id == clinic_id,
        ).first()
        if not reservation:
            return False
        if reservation.status == "HELD":
            reservation.status = "RELEASED"
            db.flush()
            return True
        return False

    @staticmethod
    def confirm_reservation(db: Session, clinic_id: str, reservation_id: str) -> Reservation:
        """Transitions hold to CONFIRMED occupancy upon verified payment & clinic booking."""
        reservation = db.query(Reservation).filter(
            Reservation.id == reservation_id,
            Reservation.clinic_id == clinic_id,
        ).with_for_update().first()

        if not reservation:
            raise SlotUnavailableError("Reservation not found.")

        now = datetime.now(timezone.utc)
        hold_exp = to_utc(reservation.hold_expires_at)
        if reservation.status == "EXPIRED" or (reservation.status == "HELD" and hold_exp and hold_exp < now):
            reservation.status = "EXPIRED"
            db.flush()
            raise HoldExpiredError("Reservation hold has expired.")

        if reservation.status not in ["HELD", "CONFIRMED"]:
            raise SlotUnavailableError(f"Cannot confirm reservation in status {reservation.status}")

        reservation.status = "CONFIRMED"
        db.flush()
        return reservation
