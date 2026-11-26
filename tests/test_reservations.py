"""Reservation Model and Overlap Protection Tests"""
from datetime import datetime, timedelta, timezone
import pytest

from backend.app.core.errors import HoldExpiredError, SlotUnavailableError
from backend.app.db.models.sessions import BookingSession
from backend.app.services.booking.session_service import SessionService
from backend.app.services.reservations.reservation_service import ReservationService


def test_hold_acquisition_and_adjacent_intervals(db):
    session = SessionService.create_session(db, clinic_id="test_clinic_1")
    SessionService.record_consent(db, session_id=session.id)

    base_time = datetime(2026, 11, 30, 10, 0, tzinfo=timezone.utc)
    # Service has 30 mins duration + 5 min before + 5 min after buffer
    slot1_start = base_time
    slot1_end = base_time + timedelta(minutes=30)  # 10:00 - 10:30 (buffer: 09:55 - 10:35)

    # 1. Acquire first hold
    hold1 = ReservationService.acquire_hold(
        db=db,
        clinic_id="test_clinic_1",
        session_id=session.id,
        doctor_id="doc_1",
        service_id="srv_1",
        start_time=slot1_start,
        end_time=slot1_end,
    )
    assert hold1.status == "HELD"
    assert hold1.buffer_start_time == slot1_start - timedelta(minutes=5)
    assert hold1.buffer_end_time == slot1_end + timedelta(minutes=5)

    # 2. Overlapping slot rejected (overlaps buffer at 10:30)
    session2 = SessionService.create_session(db, clinic_id="test_clinic_1")
    SessionService.record_consent(db, session_id=session2.id)

    slot2_start = base_time + timedelta(minutes=30)  # 10:30 (buffer start would be 10:25, colliding with 10:35!)
    slot2_end = base_time + timedelta(minutes=60)
    with pytest.raises(SlotUnavailableError):
        ReservationService.acquire_hold(
            db=db,
            clinic_id="test_clinic_1",
            session_id=session2.id,
            doctor_id="doc_1",
            service_id="srv_1",
            start_time=slot2_start,
            end_time=slot2_end,
        )

    # 3. Adjacent non-overlapping interval allowed (starts after buffer at 10:40)
    slot3_start = base_time + timedelta(minutes=40)  # buffer start: 10:35
    slot3_end = base_time + timedelta(minutes=70)    # 10:40 - 11:10
    hold3 = ReservationService.acquire_hold(
        db=db,
        clinic_id="test_clinic_1",
        session_id=session2.id,
        doctor_id="doc_1",
        service_id="srv_1",
        start_time=slot3_start,
        end_time=slot3_end,
    )
    assert hold3.status == "HELD"


def test_expired_hold_replacement(db):
    session = SessionService.create_session(db, clinic_id="test_clinic_1")
    SessionService.record_consent(db, session_id=session.id)

    start_time = datetime(2026, 12, 1, 14, 0, tzinfo=timezone.utc)
    end_time = datetime(2026, 12, 1, 14, 30, tzinfo=timezone.utc)

    # Create hold and simulate expiration
    hold = ReservationService.acquire_hold(
        db=db,
        clinic_id="test_clinic_1",
        session_id=session.id,
        doctor_id="doc_1",
        service_id="srv_1",
        start_time=start_time,
        end_time=end_time,
    )
    # Set expiration to past
    hold.hold_expires_at = datetime.now(timezone.utc) - timedelta(minutes=5)
    db.commit()

    # Another session tries to acquire the same slot
    session2 = SessionService.create_session(db, clinic_id="test_clinic_1")
    SessionService.record_consent(db, session_id=session2.id)

    new_hold = ReservationService.acquire_hold(
        db=db,
        clinic_id="test_clinic_1",
        session_id=session2.id,
        doctor_id="doc_1",
        service_id="srv_1",
        start_time=start_time,
        end_time=end_time,
    )
    assert new_hold.status == "HELD"
    assert new_hold.id != hold.id

    # Refresh original hold
    db.refresh(hold)
    assert hold.status == "EXPIRED"


def test_confirmation_of_expired_hold_rejected(db):
    session = SessionService.create_session(db, clinic_id="test_clinic_1")
    SessionService.record_consent(db, session_id=session.id)

    start_time = datetime(2026, 12, 2, 11, 0, tzinfo=timezone.utc)
    end_time = datetime(2026, 12, 2, 11, 30, tzinfo=timezone.utc)

    hold = ReservationService.acquire_hold(
        db=db,
        clinic_id="test_clinic_1",
        session_id=session.id,
        doctor_id="doc_1",
        service_id="srv_1",
        start_time=start_time,
        end_time=end_time,
    )
    hold.hold_expires_at = datetime.now(timezone.utc) - timedelta(minutes=10)
    db.commit()

    with pytest.raises(HoldExpiredError):
        ReservationService.confirm_reservation(db, clinic_id="test_clinic_1", reservation_id=hold.id)
