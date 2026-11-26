"""Public Clinic Information Endpoints"""
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.app.db.models.catalog import Doctor, Service
from backend.app.db.models.clinics import Clinic
from backend.app.db.session import get_db
from backend.app.schemas.common import ClinicPublicResponse, DoctorPublicResponse, ServicePublicResponse

router = APIRouter(prefix="/public/clinics", tags=["Public Clinics"])


@router.get("/{slug}", response_model=ClinicPublicResponse)
def get_clinic_by_slug(slug: str, db: Session = Depends(get_db)):
    clinic = db.query(Clinic).filter(Clinic.slug == slug, Clinic.is_active == True).first()
    if not clinic:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Clinic not found")
    return ClinicPublicResponse(
        id=str(clinic.id),
        slug=clinic.slug,
        name=clinic.name,
        timezone=clinic.timezone,
        contact_email=clinic.contact_email,
        contact_phone=clinic.contact_phone,
        address=clinic.address,
    )


@router.get("/{slug}/doctors", response_model=List[DoctorPublicResponse])
def get_clinic_doctors(slug: str, db: Session = Depends(get_db)):
    clinic = db.query(Clinic).filter(Clinic.slug == slug, Clinic.is_active == True).first()
    if not clinic:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Clinic not found")
    doctors = db.query(Doctor).filter(Doctor.clinic_id == clinic.id, Doctor.is_active == True).all()
    return [
        DoctorPublicResponse(
            id=str(d.id),
            public_id=d.public_id,
            name=d.name,
            specialization=d.specialization,
            bio=d.bio,
            languages=d.languages,
        )
        for d in doctors
    ]


@router.get("/{slug}/services", response_model=List[ServicePublicResponse])
def get_clinic_services(slug: str, db: Session = Depends(get_db)):
    clinic = db.query(Clinic).filter(Clinic.slug == slug, Clinic.is_active == True).first()
    if not clinic:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Clinic not found")
    services = db.query(Service).filter(Service.clinic_id == clinic.id, Service.is_active == True).all()
    return [
        ServicePublicResponse(
            id=str(s.id),
            public_id=s.public_id,
            name=s.name,
            description=s.description,
            duration_minutes=s.duration_minutes,
            price_minor=s.price_minor,
            currency=s.currency,
        )
        for s in services
    ]
