"""Cancellation Policy and Rescheduling Tests"""
import json
from datetime import datetime, timedelta, timezone
import pytest

from backend.app.db.models.appointments import Appointment
from backend.app.db.models.patients import Patient
from backend.app.db.models.reservations import Reservation
from backend.app.services.booking.session_service import SessionService
from backend.app.services.policies.policy_service import PolicyService
from backend.app.services.reservations.reservation_service import ReservationService
from backend.app.services.scheduling.availability_service import AvailabilityService


def test_cancellation_policy_quotes_and_execution(db):
    session = SessionService.create_session(db, clinic_id="test_clinic_1")
    SessionService.record_consent(db, session_id=session.id)

    # 1. Create confirmed appointment 3 days in the future (eligible for refund)
    future_start = datetime.now(timezone.utc) + timedelta(days=3)
    future_end = future_start + timedelta(minutes=30)
    hold = ReservationService.acquire_hold(
        db=db,
        clinic_id="test_clinic_1",
        session_id=session.id,
        doctor_id="doc_1",
        service_id="srv_1",
        start_time=future_start,
        end_time=future_end,
    )
    hold.status = "CONFIRMED"

    patient = Patient(clinic_id="test_clinic_1", full_name="John Doe", mobile="+919876543201")
    db.add(patient)
    db.flush()

    cancellation_policy = {
        "cutoff_hours": 24,
        "refund_percentage": 100,
    }
    apt = Appointment(
        clinic_id="test_clinic_1",
        patient_id=patient.id,
        doctor_id="doc_1",
        service_id="srv_1",
        reservation_id=hold.id,
        status="CONFIRMED",
        start_time=future_start,
        end_time=future_end,
        fee_minor=50000,
        currency="INR",
        cancellation_policy_snapshot=json.dumps(cancellation_policy),
    )
    db.add(apt)
    db.commit()

    # Get cancellation quote -> eligible for 100% refund
    quote = PolicyService.get_cancellation_quote(apt)
    assert quote["eligible_for_refund"] is True
    assert quote["refund_amount_minor"] == 50000

    # Execute cancellation
    res = PolicyService.execute_cancellation(db, appointment_public_id=apt.public_id, reason="Schedule conflict")
    assert res["status"] == "cancelled"

    db.refresh(apt)
    assert apt.status == "CANCELLED"
    db.refresh(hold)
    assert hold.status == "RELEASED"


def test_late_cancellation_non_refundable(db):
    session = SessionService.create_session(db, clinic_id="test_clinic_1")
    SessionService.record_consent(db, session_id=session.id)

    # Appointment starting in 2 hours (less than 24h cutoff)
    near_start = datetime.now(timezone.utc) + timedelta(hours=2)
    near_end = near_start + timedelta(minutes=30)
    hold = ReservationService.acquire_hold(
        db=db,
        clinic_id="test_clinic_1",
        session_id=session.id,
        doctor_id="doc_1",
        service_id="srv_1",
        start_time=near_start,
        end_time=near_end,
    )
    hold.status = "CONFIRMED"

    patient = Patient(clinic_id="test_clinic_1", full_name="Jane Doe", mobile="+919876543202")
    db.add(patient)
    db.flush()

    apt = Appointment(
        clinic_id="test_clinic_1",
        patient_id=patient.id,
        doctor_id="doc_1",
        service_id="srv_1",
        reservation_id=hold.id,
        status="CONFIRMED",
        start_time=near_start,
        end_time=near_end,
        fee_minor=50000,
        currency="INR",
        cancellation_policy_snapshot=json.dumps({"cutoff_hours": 24, "refund_percentage": 100}),
    )
    db.add(apt)
    db.commit()

    quote = PolicyService.get_cancellation_quote(apt)
    assert quote["eligible_for_refund"] is False
    assert quote["refund_amount_minor"] == 0


def test_reschedule_execution(db):
    session = SessionService.create_session(db, clinic_id="test_clinic_1")
    SessionService.record_consent(db, session_id=session.id)

    apt_start = datetime(2026, 12, 10, 10, 0, tzinfo=timezone.utc)
    apt_end = datetime(2026, 12, 10, 10, 30, tzinfo=timezone.utc)
    hold = ReservationService.acquire_hold(
        db=db,
        clinic_id="test_clinic_1",
        session_id=session.id,
        doctor_id="doc_1",
        service_id="srv_1",
        start_time=apt_start,
        end_time=apt_end,
    )
    hold.status = "CONFIRMED"

    patient = Patient(clinic_id="test_clinic_1", full_name="Mark Smith", mobile="+919876543203")
    db.add(patient)
    db.flush()

    apt = Appointment(
        clinic_id="test_clinic_1",
        patient_id=patient.id,
        doctor_id="doc_1",
        service_id="srv_1",
        reservation_id=hold.id,
        status="CONFIRMED",
        start_time=apt_start,
        end_time=apt_end,
        fee_minor=50000,
        currency="INR",
    )
    db.add(apt)
    db.commit()

    # Target new slot
    new_start = datetime(2026, 12, 11, 14, 0, tzinfo=timezone.utc)
    new_end = datetime(2026, 12, 11, 14, 30, tzinfo=timezone.utc)
    slot_token = AvailabilityService.generate_slot_token(
        clinic_id="test_clinic_1",
        doctor_id="doc_1",
        service_id="srv_1",
        start_time=new_start,
        end_time=new_end,
        fee_minor=50000,
        currency="INR",
    )

    rescheduled_apt = PolicyService.execute_reschedule(
        db=db,
        appointment_public_id=apt.public_id,
        new_slot_token=slot_token,
    )
    assert rescheduled_apt.status == "RESCHEDULED"
    assert rescheduled_apt.start_time == new_start
    assert rescheduled_apt.end_time == new_end
