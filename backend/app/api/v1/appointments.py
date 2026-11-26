"""Appointment Management, Recovery, Rescheduling, and ICS Invites"""
from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from backend.app.adapters.clinics.mock_clinic_adapter import MockClinicAdapter
from backend.app.core.config import settings
from backend.app.db.models.appointments import Appointment, RecoveryOffer
from backend.app.db.models.audit import AuditEvent, StaffReviewTask
from backend.app.db.models.catalog import Doctor, Service
from backend.app.db.models.clinics import Clinic
from backend.app.db.session import get_db
from backend.app.schemas.common import (
    CancellationExecuteRequest,
    RescheduleExecuteRequest,
    RescheduleQuoteRequest,
)
from backend.app.services.notifications.calendar_invite import generate_ics_calendar
from backend.app.services.policies.policy_service import PolicyService
from backend.app.services.recovery.rescue_loop_service import RescueLoopService

router = APIRouter(prefix="/appointments", tags=["Appointments & Recovery"])


@router.get("/{public_id}")
def get_appointment(public_id: str, db: Session = Depends(get_db)):
    appointment = db.query(Appointment).filter(Appointment.public_id == public_id).first()
    if not appointment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found")

    doctor = db.query(Doctor).filter(Doctor.id == appointment.doctor_id).first()
    service = db.query(Service).filter(Service.id == appointment.service_id).first()

    return {
        "public_id": appointment.public_id,
        "status": appointment.status,
        "doctor_name": doctor.name if doctor else "Unknown Doctor",
        "service_name": service.name if service else "Medical Service",
        "start_time": appointment.start_time.isoformat(),
        "end_time": appointment.end_time.isoformat(),
        "fee_minor": appointment.fee_minor,
        "currency": appointment.currency,
        "external_calendar_id": appointment.external_calendar_id,
        "external_reference": appointment.external_reference,
    }


@router.post("/{public_id}/reschedule-quotes")
def get_reschedule_quote(public_id: str, req: RescheduleQuoteRequest, db: Session = Depends(get_db)):
    return PolicyService.get_reschedule_quote(db, appointment_public_id=public_id, new_slot_token=req.new_slot_token)


@router.post("/{public_id}/reschedule")
def execute_reschedule(public_id: str, req: RescheduleExecuteRequest, db: Session = Depends(get_db)):
    clinic_adapter = MockClinicAdapter(base_url=settings.MOCK_CLINIC_BASE_URL)
    apt = PolicyService.execute_reschedule(
        db=db,
        appointment_public_id=public_id,
        new_slot_token=req.new_slot_token,
        clinic_adapter=clinic_adapter,
    )
    return {
        "status": apt.status,
        "public_id": apt.public_id,
        "new_start_time": apt.start_time.isoformat(),
        "new_end_time": apt.end_time.isoformat(),
    }


@router.post("/{public_id}/cancellation-quotes")
def get_cancellation_quote(public_id: str, db: Session = Depends(get_db)):
    appointment = db.query(Appointment).filter(Appointment.public_id == public_id).first()
    if not appointment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found")
    return PolicyService.get_cancellation_quote(appointment)


@router.post("/{public_id}/cancel")
def cancel_appointment(public_id: str, req: CancellationExecuteRequest, db: Session = Depends(get_db)):
    clinic_adapter = MockClinicAdapter(base_url=settings.MOCK_CLINIC_BASE_URL)
    return PolicyService.execute_cancellation(
        db=db,
        appointment_public_id=public_id,
        reason=req.reason,
        clinic_adapter=clinic_adapter,
    )


@router.get("/{public_id}/calendar.ics")
def download_calendar_invite(public_id: str, db: Session = Depends(get_db)):
    appointment = db.query(Appointment).filter(Appointment.public_id == public_id).first()
    if not appointment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found")

    clinic = db.query(Clinic).filter(Clinic.id == appointment.clinic_id).first()
    doctor = db.query(Doctor).filter(Doctor.id == appointment.doctor_id).first()
    service = db.query(Service).filter(Service.id == appointment.service_id).first()

    ics_content = generate_ics_calendar(
        appointment=appointment,
        clinic_name=clinic.name if clinic else "Clinic",
        doctor_name=doctor.name if doctor else "Doctor",
        service_name=service.name if service else "Service",
    )
    return Response(
        content=ics_content,
        media_type="text/calendar",
        headers={"Content-Disposition": f"attachment; filename=appointment_{public_id}.ics"},
    )


@router.get("/{public_id}/history")
def get_appointment_history(public_id: str, db: Session = Depends(get_db)):
    appointment = db.query(Appointment).filter(Appointment.public_id == public_id).first()
    if not appointment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found")

    events = db.query(AuditEvent).filter(
        AuditEvent.clinic_id == appointment.clinic_id,
        AuditEvent.actor_id == str(appointment.id),
    ).order_by(AuditEvent.created_at.desc()).all()

    return [
        {
            "event_type": ev.event_type,
            "details": ev.details,
            "created_at": ev.created_at.isoformat(),
        }
        for ev in events
    ]


@router.get("/{public_id}/recovery-offers")
def get_recovery_offers(public_id: str, db: Session = Depends(get_db)):
    appointment = db.query(Appointment).filter(Appointment.public_id == public_id).first()
    if not appointment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found")

    offers = db.query(RecoveryOffer).filter(
        RecoveryOffer.appointment_id == appointment.id,
        RecoveryOffer.status == "OFFERED",
    ).all()

    return [
        {
            "offer_id": str(o.id),
            "alternative_doctor_id": str(o.alternative_doctor_id),
            "proposed_start_time": o.proposed_start_time.isoformat(),
            "proposed_end_time": o.proposed_end_time.isoformat(),
            "status": o.status,
            "expires_at": o.expires_at.isoformat(),
        }
        for o in offers
    ]


@router.post("/{public_id}/recovery-offers/{offer_id}/accept")
def accept_recovery_offer(public_id: str, offer_id: str, db: Session = Depends(get_db)):
    clinic_adapter = MockClinicAdapter(base_url=settings.MOCK_CLINIC_BASE_URL)
    apt = RescueLoopService.accept_recovery_offer(db=db, offer_id=offer_id, clinic_adapter=clinic_adapter)
    return {
        "status": "accepted",
        "public_id": apt.public_id,
        "new_start_time": apt.start_time.isoformat(),
        "new_end_time": apt.end_time.isoformat(),
    }


@router.post("/{public_id}/handoff")
def request_appointment_handoff(public_id: str, payload: dict, db: Session = Depends(get_db)):
    appointment = db.query(Appointment).filter(Appointment.public_id == public_id).first()
    if not appointment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found")

    task = StaffReviewTask(
        clinic_id=appointment.clinic_id,
        task_type="patient_appointment_escalation",
        appointment_id=appointment.id,
        reason=payload.get("reason", "Patient escalated via widget."),
        status="OPEN",
    )
    db.add(task)
    db.flush()
    return {"handoff_initiated": True, "task_id": task.id}
