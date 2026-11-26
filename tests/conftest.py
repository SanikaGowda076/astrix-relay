"""Pytest Fixtures and Test Setup"""
import os
import sys
from datetime import datetime, timedelta, timezone
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

# Add project root to sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from backend.app.core.security import hash_password
from backend.app.db.base import Base
from backend.app.db.models import (
    Clinic,
    ClinicStaffMembership,
    Doctor,
    DoctorService,
    Patient,
    PatientContactPoint,
    Resource,
    ScheduleRule,
    Service,
    StaffUser,
)
from backend.app.db.session import get_db
from backend.app.main import app

# In-memory test engine with StaticPool so all connections share the same memory DB
test_engine = create_engine(
    "sqlite:///:memory:",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


@pytest.fixture(scope="function")
def db():
    Base.metadata.create_all(bind=test_engine)
    session = TestingSessionLocal()
    try:
        # Seed test clinic
        clinic = Clinic(
            id="test_clinic_1",
            slug="test-dental",
            name="Test Dental Clinic",
            timezone="Asia/Kolkata",
            contact_email="test@dental.test",
            contact_phone="+91-9999999999",
            is_active=True,
        )
        session.add(clinic)

        # Seed staff
        staff = StaffUser(
            id="staff_user_1",
            email="admin@dental.test",
            hashed_password=hash_password("TestPassword123!"),
            full_name="Dr. Test Staff",
            is_active=True,
        )
        session.add(staff)
        session.flush()

        session.add(ClinicStaffMembership(
            clinic_id=clinic.id,
            staff_user_id=staff.id,
            role="owner",
            is_active=True,
        ))

        # Seed Doctor
        doctor = Doctor(
            id="doc_1",
            clinic_id=clinic.id,
            public_id="doc_test_rao",
            name="Dr. Test Rao",
            specialization="Dentistry",
            is_active=True,
        )
        session.add(doctor)

        # Seed Service
        service = Service(
            id="srv_1",
            clinic_id=clinic.id,
            public_id="srv_test_clean",
            name="Teeth Cleaning",
            duration_minutes=30,
            buffer_before_minutes=5,
            buffer_after_minutes=5,
            price_minor=50000,
            currency="INR",
            is_active=True,
        )
        session.add(service)
        session.flush()

        session.add(DoctorService(
            clinic_id=clinic.id,
            doctor_id=doctor.id,
            service_id=service.id,
        ))

        # Seed Monday schedule rule 09:00 - 17:00
        for day in range(7):
            session.add(ScheduleRule(
                clinic_id=clinic.id,
                doctor_id=doctor.id,
                day_of_week=day,
                start_time="09:00",
                end_time="17:00",
                is_active=True,
            ))

        session.commit()
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=test_engine)


@pytest.fixture(scope="function")
def client(db):
    def override_get_db():
        try:
            yield db
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
