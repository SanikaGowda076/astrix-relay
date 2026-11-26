"""Booking Session Workflow Endpoints"""
from datetime import date, datetime, timezone
from typing import Any, Dict
from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from sqlalchemy.orm import Session

from backend.app.core.errors import (
    AstrixError,
    ConsentRequiredError,
    NotFoundError,
    VerificationRequiredError,
)
from backend.app.db.models.clinics import Clinic
from backend.app.db.models.reservations import Reservation
from backend.app.db.models.sessions import BookingConstraintVersion, BookingSession
from backend.app.db.session import get_db
from backend.app.schemas.common import (
    BookingSessionCreateRequest,
    BookingSessionResponse,
    ConsentRequest,
    HoldCreateRequest,
    MessageRequest,
)
from backend.app.services.ai.booking_pact import BookingPactService
from backend.app.services.ai.intent_interpreter import IntentInterpreter
from backend.app.services.ai.safety import TEMPLATES, SafetyGuard
from backend.app.services.ai.tool_registry import ToolContext, ToolRegistry
from backend.app.services.booking.session_service import SessionService
from backend.app.services.reservations.reservation_service import ReservationService
from backend.app.services.scheduling.availability_service import AvailabilityService

router = APIRouter(prefix="/booking-sessions", tags=["Booking Sessions"])


@router.post("", response_model=BookingSessionResponse)
def create_booking_session(req: BookingSessionCreateRequest, db: Session = Depends(get_db)):
    clinic = db.query(Clinic).filter(Clinic.slug == req.clinic_slug, Clinic.is_active == True).first()
    if not clinic:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Clinic not found")

    session = SessionService.create_session(db, clinic_id=clinic.id, channel=req.channel)
    return BookingSessionResponse(
        id=str(session.id),
        public_id=session.public_id,
        clinic_id=str(session.clinic_id),
        state=session.state,
        channel=session.channel,
        patient_mobile=session.patient_mobile,
        patient_name=session.patient_name,
        is_consent_given=session.is_consent_given,
        is_identity_verified=session.is_identity_verified,
        current_reservation_id=session.current_reservation_id,
        current_payment_id=session.current_payment_id,
        created_at=session.created_at,
        expires_at=session.expires_at,
    )


@router.get("/{session_id}", response_model=BookingSessionResponse)
def get_booking_session(session_id: str, db: Session = Depends(get_db)):
    session = db.query(BookingSession).filter(BookingSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking session not found")
    return BookingSessionResponse(
        id=str(session.id),
        public_id=session.public_id,
        clinic_id=str(session.clinic_id),
        state=session.state,
        channel=session.channel,
        patient_mobile=session.patient_mobile,
        patient_name=session.patient_name,
        is_consent_given=session.is_consent_given,
        is_identity_verified=session.is_identity_verified,
        current_reservation_id=session.current_reservation_id,
        current_payment_id=session.current_payment_id,
        created_at=session.created_at,
        expires_at=session.expires_at,
    )


@router.post("/{session_id}/consent")
def submit_consent(session_id: str, req: ConsentRequest, request: Request, db: Session = Depends(get_db)):
    ip_hash = str(hash(request.client.host)) if request.client else None
    user_agent = request.headers.get("user-agent")
    session = SessionService.record_consent(
        db,
        session_id=session_id,
        consent_type=req.consent_type,
        ip_hash=ip_hash,
        user_agent=user_agent,
    )
    return {"status": "consented", "session_state": session.state}


@router.post("/{session_id}/messages")
def post_message(session_id: str, req: MessageRequest, db: Session = Depends(get_db)):
    session = db.query(BookingSession).filter(BookingSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking session not found")

    # Safety Guard & Intent interpretation
    intent, canned_response = IntentInterpreter.interpret(req.message, lang=req.lang)
    if canned_response:
        return {
            "reply": canned_response,
            "session_state": session.state,
            "safety_interrupted": True,
        }

    # If patient has not consented yet, ask for consent first
    if not session.is_consent_given:
        return {
            "reply": TEMPLATES.get(req.lang, TEMPLATES["en"])["consent_notice"],
            "requires_consent": True,
            "session_state": session.state,
        }

    ctx = ToolContext(db=db, clinic_id=str(session.clinic_id), session_id=str(session.id))
    return {
        "reply": f"Understood: searching availability for {intent.service_query or 'consultation'}.",
        "intent": intent.model_dump(),
        "session_state": session.state,
    }


@router.post("/{session_id}/holds")
def create_slot_hold(session_id: str, req: HoldCreateRequest, db: Session = Depends(get_db)):
    session = db.query(BookingSession).filter(BookingSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking session not found")

    ctx = ToolContext(db=db, clinic_id=str(session.clinic_id), session_id=str(session.id))
    return ToolRegistry.tool_create_hold(ctx, session, {"slot_token": req.slot_token})


@router.delete("/{session_id}/holds/{hold_id}")
def release_slot_hold(session_id: str, hold_id: str, db: Session = Depends(get_db)):
    session = db.query(BookingSession).filter(BookingSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking session not found")

    # Look up hold by public ID or UUID
    reservation = db.query(Reservation).filter(
        Reservation.clinic_id == session.clinic_id,
        (Reservation.public_id == hold_id) | (Reservation.id == hold_id),
    ).first()

    if not reservation:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hold not found")

    released = ReservationService.release_hold(db, clinic_id=session.clinic_id, reservation_id=reservation.id)
    return {"released": released, "hold_id": hold_id}
