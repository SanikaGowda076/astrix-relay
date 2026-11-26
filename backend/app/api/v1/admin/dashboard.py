"""Clinic Staff Administration and Operational Endpoints"""
from datetime import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from backend.app.adapters.clinics.mock_clinic_adapter import MockClinicAdapter
from backend.app.core.config import settings
from backend.app.core.errors import AccessDeniedError, NotFoundError
from backend.app.core.tenancy import StaffPrincipal, get_current_staff
from backend.app.db.models.appointments import Appointment
from backend.app.db.models.audit import AuditEvent, StaffReviewTask
from backend.app.db.models.catalog import Doctor
from backend.app.db.models.clinics import Clinic
from backend.app.db.models.connectors import ConnectorConfiguration
from backend.app.db.models.payments import Payment
from backend.app.db.models.reservations import Reservation
from backend.app.db.session import get_db
from backend.app.services.recovery.rescue_loop_service import RescueLoopService

router = APIRouter(prefix="/admin", tags=["Clinic Admin"])


class DoctorUnavailabilityRequest(BaseModel):
    start_datetime: datetime
    end_datetime: datetime
    reason: Optional[str] = "Emergency absence"


class ResolveTaskRequest(BaseModel):
    resolution_notes: str


@router.get("/dashboard")
def get_dashboard(
    clinic_id: str = Query(...),
    staff: StaffPrincipal = Depends(get_current_staff),
    db: Session = Depends(get_db),
):
    if not staff.has_role(clinic_id, ["owner", "admin", "receptionist"]):
        raise AccessDeniedError("Access denied to this clinic dashboard")

    total_appointments = db.query(Appointment).filter(Appointment.clinic_id == clinic_id).count()
    active_holds = db.query(Reservation).filter(Reservation.clinic_id == clinic_id, Reservation.status == "HELD").count()
    open_tasks = db.query(StaffReviewTask).filter(StaffReviewTask.clinic_id == clinic_id, StaffReviewTask.status == "OPEN").count()
    total_revenue_minor = sum(
        p.amount_minor for p in db.query(Payment).filter(Payment.clinic_id == clinic_id, Payment.status == "CAPTURED").all()
    )

    return {
        "clinic_id": clinic_id,
        "total_appointments": total_appointments,
        "active_holds": active_holds,
        "open_review_tasks": open_tasks,
        "total_revenue_minor": total_revenue_minor,
        "currency": "INR",
    }


@router.get("/review-tasks")
def list_review_tasks(
    clinic_id: str = Query(...),
    staff: StaffPrincipal = Depends(get_current_staff),
    db: Session = Depends(get_db),
):
    if not staff.has_role(clinic_id, ["owner", "admin", "receptionist"]):
        raise AccessDeniedError()

    tasks = db.query(StaffReviewTask).filter(StaffReviewTask.clinic_id == clinic_id).order_by(StaffReviewTask.created_at.desc()).all()
    return [
        {
            "id": t.id,
            "task_type": t.task_type,
            "appointment_id": t.appointment_id,
            "session_id": t.session_id,
            "reason": t.reason,
            "status": t.status,
            "resolution_notes": t.resolution_notes,
            "created_at": t.created_at.isoformat(),
        }
        for t in tasks
    ]


@router.post("/review-tasks/{task_id}/resolve")
def resolve_review_task(
    task_id: str,
    req: ResolveTaskRequest,
    staff: StaffPrincipal = Depends(get_current_staff),
    db: Session = Depends(get_db),
):
    task = db.query(StaffReviewTask).filter(StaffReviewTask.id == task_id).first()
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")

    if not staff.has_role(task.clinic_id, ["owner", "admin", "receptionist"]):
        raise AccessDeniedError()

    task.status = "RESOLVED"
    task.assigned_to = str(staff.staff_id)
    task.resolution_notes = req.resolution_notes
    db.flush()
    return {"status": "resolved", "task_id": task.id}


@router.post("/doctors/{doctor_id}/unavailability")
def declare_doctor_unavailability(
    doctor_id: str,
    req: DoctorUnavailabilityRequest,
    clinic_id: str = Query(...),
    staff: StaffPrincipal = Depends(get_current_staff),
    db: Session = Depends(get_db),
):
    if not staff.has_role(clinic_id, ["owner", "admin"]):
        raise AccessDeniedError("Only owners and admins can declare doctor unavailability.")

    clinic_adapter = MockClinicAdapter(base_url=settings.MOCK_CLINIC_BASE_URL)
    result = RescueLoopService.declare_doctor_unavailability(
        db=db,
        clinic_id=clinic_id,
        doctor_id=doctor_id,
        start_datetime=req.start_datetime,
        end_datetime=req.end_datetime,
        reason=req.reason or "Emergency leave",
        clinic_adapter=clinic_adapter,
    )
    return result


@router.get("/audit-events")
def get_audit_events(
    clinic_id: str = Query(...),
    staff: StaffPrincipal = Depends(get_current_staff),
    db: Session = Depends(get_db),
):
    if not staff.has_role(clinic_id, ["owner", "admin"]):
        raise AccessDeniedError()

    events = db.query(AuditEvent).filter(AuditEvent.clinic_id == clinic_id).order_by(AuditEvent.created_at.desc()).limit(100).all()
    return [
        {
            "id": str(e.id),
            "actor_type": e.actor_type,
            "actor_id": e.actor_id,
            "event_type": e.event_type,
            "details": e.details,
            "created_at": e.created_at.isoformat(),
        }
        for e in events
    ]


@router.post("/connectors/{connector_id}/test")
def test_connector(
    connector_id: str,
    staff: StaffPrincipal = Depends(get_current_staff),
    db: Session = Depends(get_db),
):
    connector = db.query(ConnectorConfiguration).filter(ConnectorConfiguration.id == connector_id).first()
    if not connector:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Connector not found")

    if not staff.has_role(connector.clinic_id, ["owner", "admin"]):
        raise AccessDeniedError()

    adapter = MockClinicAdapter(base_url=settings.MOCK_CLINIC_BASE_URL)
    is_healthy = adapter.health_check()
    return {"connector_id": connector.id, "status": "healthy" if is_healthy else "unreachable"}
