"""Availability and FlexMap Alternative Endpoints"""
from datetime import date
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from backend.app.db.models.sessions import BookingSession
from backend.app.db.session import get_db
from backend.app.services.ai.flexmap import FlexMapEngine
from backend.app.services.scheduling.availability_service import AvailabilityService

router = APIRouter(prefix="/booking-sessions", tags=["Availability & Alternatives"])


class AvailabilitySearchRequest(BaseModel):
    service_id: str
    date: str  # YYYY-MM-DD
    doctor_id: Optional[str] = None


class AlternativesSearchRequest(BaseModel):
    service_id: str
    date: str  # YYYY-MM-DD
    doctor_id: Optional[str] = None
    preferred_time_window: Optional[str] = None
    max_budget_minor: Optional[int] = None
    accessibility_requirements: Optional[List[str]] = None


@router.post("/{session_id}/availability")
def search_availability(session_id: str, req: AvailabilitySearchRequest, db: Session = Depends(get_db)):
    session = db.query(BookingSession).filter(BookingSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking session not found")

    target_date = date.fromisoformat(req.date)
    slots = AvailabilityService.get_available_slots(
        db=db,
        clinic_id=session.clinic_id,
        service_id=req.service_id,
        target_date=target_date,
        doctor_id=req.doctor_id,
    )
    return {"slots_count": len(slots), "slots": slots}


@router.post("/{session_id}/alternatives")
def search_alternatives(session_id: str, req: AlternativesSearchRequest, db: Session = Depends(get_db)):
    session = db.query(BookingSession).filter(BookingSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking session not found")

    target_date = date.fromisoformat(req.date)
    alternatives = FlexMapEngine.explore_alternatives(
        db=db,
        session_id=session.id,
        target_date=target_date,
        service_id=req.service_id,
        preferred_doctor_id=req.doctor_id,
        preferred_time_window=req.preferred_time_window,
        max_budget_minor=req.max_budget_minor,
        accessibility_requirements=req.accessibility_requirements,
    )
    return {"alternatives_count": len(alternatives), "alternatives": alternatives}
