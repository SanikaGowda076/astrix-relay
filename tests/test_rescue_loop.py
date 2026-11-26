"""Doctor-Unavailability Rescue Loop Tests"""
from datetime import datetime, timedelta, timezone
import pytest

from backend.app.db.models.appointments import Appointment, RecoveryOffer
from backend.app.db.models.catalog import Doctor, DoctorService
from backend.app.db.models.patients import Patient
from backend.app.db.models.reservations import Reservation
from backend.app.db.models.schedules import ScheduleRule
from backend.app.services.booking.session_service import SessionService
from backend.app.services.recovery.rescue_loop_service import RescueLoopService
from backend.app.services.reservations.reservation_service import ReservationService


def test_rescue_loop_flow(db):
    session = SessionService.create_session(db, clinic_id="test_clinic_1")
    SessionService.record_consent(db, session_id=session.id)

    # Add second doctor who can cover
    doc_alt = Doctor(
        id="doc_alt",
        clinic_id="test_clinic_1",
        public_id="doc_test_alt",
        name="Dr. Alternative",
        specialization="Dentistry",
        is_active=True,
    )
    db.add(doc_alt)
    db.flush()

    db.add(DoctorService(clinic_id="test_clinic_1", doctor_id=doc_alt.id, service_id="srv_1"))
    for d in range(7):
        db.add(ScheduleRule(clinic_id="test_clinic_1", doctor_id=doc_alt.id, day_of_week=d, start_time="09:00", end_time="17:00", is_active=True))

    # Existing appointment with doc_1 tomorrow 10:00 - 10:30
    tomorrow = (datetime.now(timezone.utc) + timedelta(days=1)).replace(hour=10, minute=0, second=0, microsecond=0)
    hold = ReservationService.acquire_hold(
        db=db,
        clinic_id="test_clinic_1",
        session_id=session.id,
        doctor_id="doc_1",
        service_id="srv_1",
        start_time=tomorrow,
        end_time=tomorrow + timedelta(minutes=30),
    )
    hold.status = "CONFIRMED"

    patient = Patient(clinic_id="test_clinic_1", full_name="Impacted Patient", mobile="+919876543209")
    db.add(patient)
    db.flush()

    apt = Appointment(
        clinic_id="test_clinic_1",
        patient_id=patient.id,
        doctor_id="doc_1",
        service_id="srv_1",
        reservation_id=hold.id,
        status="CONFIRMED",
        start_time=tomorrow,
        end_time=tomorrow + timedelta(minutes=30),
        fee_minor=50000,
        currency="INR",
    )
    db.add(apt)
    db.commit()

    # 1. Declare doctor unavailability
    disruption = RescueLoopService.declare_doctor_unavailability(
        db=db,
        clinic_id="test_clinic_1",
        doctor_id="doc_1",
        start_datetime=tomorrow - timedelta(hours=2),
        end_datetime=tomorrow + timedelta(hours=8),
        reason="Sudden Medical Leave",
    )
    assert disruption["impacted_count"] == 1
    assert disruption["offers_generated_count"] >= 1

    # 2. Check generated recovery offer
    offer = db.query(RecoveryOffer).filter(RecoveryOffer.appointment_id == apt.id).first()
    assert offer is not None
    assert offer.status == "OFFERED"
    assert offer.alternative_doctor_id == "doc_alt"

    # 3. Patient accepts recovery offer
    updated_apt = RescueLoopService.accept_recovery_offer(db=db, offer_id=offer.id)
    assert updated_apt.status == "RESCHEDULED"
    assert updated_apt.doctor_id == "doc_alt"
    db.refresh(offer)
    assert offer.status == "ACCEPTED"
