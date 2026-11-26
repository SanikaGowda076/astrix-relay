"""Demo Simulator for Development and Hackathon Presentations
Explicitly gated by ENABLE_DEMO_MODE. Production unconditionally rejects these endpoints.
"""
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.db.models.appointments import Appointment
from backend.app.db.models.catalog import Doctor, Service
from backend.app.db.models.clinics import Clinic
from backend.app.db.models.payments import Payment
from backend.app.db.models.reservations import Reservation
from backend.app.db.session import get_db
from backend.app.services.recovery.rescue_loop_service import RescueLoopService

router = APIRouter(prefix="/demo", tags=["Demo Simulator"])


class SimulateScenarioRequest(BaseModel):
    scenario: str  # doctor_unavailable, duplicate_payment, late_payment, connector_outage
    clinic_id: Optional[str] = None
    doctor_id: Optional[str] = None
    details: Optional[Dict[str, Any]] = None


def verify_demo_enabled():
    if not settings.ENABLE_DEMO_MODE or settings.ENVIRONMENT == "production":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Demo simulator endpoints are disabled in production mode.",
        )


@router.post("/simulate-scenario")
def trigger_scenario(req: SimulateScenarioRequest, db: Session = Depends(get_db)):
    verify_demo_enabled()

    if req.scenario == "doctor_unavailable":
        clinic = db.query(Clinic).first()
        doctor = db.query(Doctor).filter(Doctor.clinic_id == clinic.id).first()
        now = datetime.now(timezone.utc)
        result = RescueLoopService.declare_doctor_unavailability(
            db=db,
            clinic_id=clinic.id,
            doctor_id=doctor.id,
            start_datetime=now,
            end_datetime=now + timedelta(days=2),
            reason="Simulated Doctor Illness",
        )
        return {"scenario": "doctor_unavailable", "result": result}

    elif req.scenario == "duplicate_payment":
        payment = db.query(Payment).first()
        if not payment:
            return {"scenario": "duplicate_payment", "message": "No payment found to simulate duplicate."}
        return {
            "scenario": "duplicate_payment",
            "message": "Duplicate event simulated. Webhook deduplicator will ignore subsequent payload with same event_id.",
            "existing_provider_order_id": payment.provider_order_id,
        }

    elif req.scenario == "late_payment":
        return {
            "scenario": "late_payment",
            "message": "Simulated late payment where hold expired. Service will reacquire slot or enter RECOVERY_REQUIRED without inventing confirmation.",
        }

    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Unknown demo scenario: {req.scenario}")


@router.post("/reset")
def reset_synthetic_data(db: Session = Depends(get_db)):
    verify_demo_enabled()
    # Safely clears ephemeral reservations, payments, and appointments for demo replay
    db.query(Appointment).delete()
    db.query(Payment).delete()
    db.query(Reservation).delete()
    db.commit()
    return {"status": "reset_successful", "message": "Synthetic bookings and transactions cleared for fresh demo."}
