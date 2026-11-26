"""Database Seeding Script for ASTRIX Relay
Populates two complete fictional clinics: SmileCare Dental and Harbour Family Clinic.
"""
import os
import sys
from datetime import datetime, time, timedelta, timezone

# Add project root to sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from backend.app.core.security import hash_password
from backend.app.db.base import Base
from backend.app.db.models import (
    Clinic,
    ClinicStaffMembership,
    ConnectorConfiguration,
    Doctor,
    DoctorService,
    Patient,
    PatientContactPoint,
    Resource,
    ScheduleRule,
    Service,
    StaffUser,
)
from backend.app.db.session import SessionLocal, engine


def seed_database():
    print("Creating tables if not present...")
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    try:
        # Check if already seeded
        existing_clinic = db.query(Clinic).filter(Clinic.slug == "smilecare-dental").first()
        if existing_clinic:
            print("Database already contains seed clinics.")
            return

        print("Seeding SmileCare Dental...")
        smilecare = Clinic(
            slug="smilecare-dental",
            name="SmileCare Dental Clinic",
            timezone="Asia/Kolkata",
            contact_email="care@smilecaredental.test",
            contact_phone="+91-9876543210",
            address="102 Health Avenue, Koramangala, Bengaluru, Karnataka 560034",
            is_active=True,
        )
        db.add(smilecare)
        db.flush()

        print("Seeding Harbour Family Clinic...")
        harbour = Clinic(
            slug="harbour-family",
            name="Harbour Family Clinic",
            timezone="Asia/Kolkata",
            contact_email="contact@harbourfamily.test",
            contact_phone="+91-9123456789",
            address="45 Marine Road, Colaba, Mumbai, Maharashtra 400005",
            is_active=True,
        )
        db.add(harbour)
        db.flush()

        # Seed Staff Users
        print("Seeding staff accounts...")
        staff_smile = StaffUser(
            email="admin@smilecare.com",
            hashed_password=hash_password("SmileCareAdmin2026!"),
            full_name="Dr. Smile Admin",
            is_active=True,
        )
        db.add(staff_smile)
        db.flush()

        db.add(ClinicStaffMembership(
            clinic_id=smilecare.id,
            staff_user_id=staff_smile.id,
            role="owner",
            is_active=True,
        ))

        staff_harbour = StaffUser(
            email="admin@harbourclinic.com",
            hashed_password=hash_password("HarbourAdmin2026!"),
            full_name="Nurse Sarah Administrator",
            is_active=True,
        )
        db.add(staff_harbour)
        db.flush()

        db.add(ClinicStaffMembership(
            clinic_id=harbour.id,
            staff_user_id=staff_harbour.id,
            role="admin",
            is_active=True,
        ))

        # Seed Doctors
        print("Seeding doctors...")
        doc_aarav = Doctor(
            clinic_id=smilecare.id,
            public_id="doc_aarav_patel",
            name="Dr. Aarav Patel",
            specialization="General Dentistry",
            bio="Experienced dental surgeon specializing in preventive care and aesthetic restorations.",
            languages="en,hi,gu",
            is_active=True,
        )
        doc_ananya = Doctor(
            clinic_id=smilecare.id,
            public_id="doc_ananya_rao",
            name="Dr. Ananya Rao",
            specialization="Orthodontics & Endodontics",
            bio="Root canal specialist and certified aligner provider with 12 years clinical practice.",
            languages="en,hi,kn",
            is_active=True,
        )
        doc_vikram = Doctor(
            clinic_id=harbour.id,
            public_id="doc_vikram_seth",
            name="Dr. Vikram Seth",
            specialization="Family Medicine",
            bio="Primary care physician treating acute illnesses and chronic health management.",
            languages="en,hi,mr",
            is_active=True,
        )
        db.add_all([doc_aarav, doc_ananya, doc_vikram])
        db.flush()

        # Seed Services
        print("Seeding services...")
        srv_clean = Service(
            clinic_id=smilecare.id,
            public_id="srv_dental_clean",
            name="Comprehensive Dental Cleaning",
            description="Ultrasonic scaling, plaque removal, and fluoride polish.",
            duration_minutes=30,
            buffer_before_minutes=5,
            buffer_after_minutes=5,
            price_minor=50000,  # 500.00 INR
            currency="INR",
            is_active=True,
        )
        srv_root = Service(
            clinic_id=smilecare.id,
            public_id="srv_dental_root",
            name="Root Canal Consultation & Therapy",
            description="Precision rotary endodontic treatment under magnification.",
            duration_minutes=60,
            buffer_before_minutes=5,
            buffer_after_minutes=10,
            price_minor=250000,  # 2500.00 INR
            currency="INR",
            is_active=True,
        )
        srv_consult = Service(
            clinic_id=harbour.id,
            public_id="srv_general_consult",
            name="General Health Consultation",
            description="Comprehensive doctor review, vitals assessment, and prescription guidance.",
            duration_minutes=20,
            buffer_before_minutes=5,
            buffer_after_minutes=5,
            price_minor=40000,  # 400.00 INR
            currency="INR",
            is_active=True,
        )
        db.add_all([srv_clean, srv_root, srv_consult])
        db.flush()

        # Link Doctors to Services
        db.add_all([
            DoctorService(clinic_id=smilecare.id, doctor_id=doc_aarav.id, service_id=srv_clean.id),
            DoctorService(clinic_id=smilecare.id, doctor_id=doc_ananya.id, service_id=srv_clean.id),
            DoctorService(clinic_id=smilecare.id, doctor_id=doc_ananya.id, service_id=srv_root.id),
            DoctorService(clinic_id=harbour.id, doctor_id=doc_vikram.id, service_id=srv_consult.id),
        ])

        # Seed Resources (e.g. Dental Chairs)
        chair1 = Resource(
            clinic_id=smilecare.id,
            public_id="res_chair_1",
            name="Dental Operatory 1 (Wheelchair Accessible)",
            resource_type="dental_chair",
            is_active=True,
        )
        chair2 = Resource(
            clinic_id=smilecare.id,
            public_id="res_chair_2",
            name="Dental Operatory 2",
            resource_type="dental_chair",
            is_active=True,
        )
        db.add_all([chair1, chair2])

        # Seed Schedule Rules (Mon-Fri 09:00 - 17:00, Sat 09:00 - 13:00)
        print("Seeding weekly schedules...")
        for doc in [doc_aarav, doc_ananya, doc_vikram]:
            for day in range(0, 5):  # Mon-Fri
                db.add(ScheduleRule(
                    clinic_id=doc.clinic_id,
                    doctor_id=doc.id,
                    day_of_week=day,
                    start_time="09:00",
                    end_time="17:00",
                    is_active=True,
                ))
            # Saturday half day
            db.add(ScheduleRule(
                clinic_id=doc.clinic_id,
                doctor_id=doc.id,
                day_of_week=5,
                start_time="09:00",
                end_time="13:00",
                is_active=True,
            ))

        # Seed synthetic patients
        pat1 = Patient(
            clinic_id=smilecare.id,
            public_id="pat_rohit_mehta",
            full_name="Rohit Mehta",
            mobile="+919876500001",
            email="rohit.mehta@example.test",
        )
        db.add(pat1)
        db.flush()

        db.add(PatientContactPoint(
            clinic_id=smilecare.id,
            patient_id=pat1.id,
            contact_type="phone",
            value="+919876500001",
            is_verified=True,
            verified_at=datetime.now(timezone.utc),
        ))

        db.commit()
        print("Database seeded successfully with SmileCare Dental and Harbour Family Clinic!")
    finally:
        db.close()


if __name__ == "__main__":
    seed_database()
