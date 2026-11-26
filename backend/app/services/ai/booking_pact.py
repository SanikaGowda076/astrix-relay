"""Booking Pact Model and Version Management"""
import json
import secrets
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.app.core.errors import NotFoundError, PreferenceApprovalRequiredError
from backend.app.db.models.sessions import BookingConstraintVersion, BookingSession


class ConstraintApprovalToken(BaseModel):
    token: str
    version: int
    clinic_id: str
    session_id: str
    proposed_changes: Dict[str, Any]


class BookingPactService:
    @staticmethod
    def get_latest_pact(db: Session, session_id: str) -> Optional[BookingConstraintVersion]:
        return db.query(BookingConstraintVersion).filter(
            BookingConstraintVersion.session_id == session_id,
        ).order_by(BookingConstraintVersion.version.desc()).first()

    @staticmethod
    def create_new_version(
        db: Session,
        session_id: str,
        service_id: Optional[str] = None,
        doctor_id: Optional[str] = None,
        date_preference: Optional[str] = None,
        time_window_start: Optional[str] = None,
        time_window_end: Optional[str] = None,
        max_fee_minor: Optional[int] = None,
        accessibility_requirements: Optional[List[str]] = None,
        allow_doctor_change: bool = False,
        is_approved: bool = False,
        approval_source: str = "flexmap_alternative",
    ) -> BookingConstraintVersion:
        """Creates a versioned constraint snapshot for the Booking Pact."""
        session = db.query(BookingSession).filter(BookingSession.id == session_id).first()
        if not session:
            raise NotFoundError("Booking session not found.")

        current = BookingPactService.get_latest_pact(db, session_id)
        new_version_num = (current.version + 1) if current else 1

        acc_json = json.dumps(accessibility_requirements or [])
        pact = BookingConstraintVersion(
            clinic_id=session.clinic_id,
            session_id=session.id,
            version=new_version_num,
            service_id=service_id,
            doctor_id=doctor_id,
            date_preference=date_preference,
            time_window_start=time_window_start,
            time_window_end=time_window_end,
            max_fee_minor=max_fee_minor,
            accessibility_requirements=acc_json,
            allow_doctor_change=allow_doctor_change,
            is_approved=is_approved,
            approval_source=approval_source,
        )
        db.add(pact)
        db.flush()
        return pact

    @staticmethod
    def approve_version(db: Session, session_id: str, version_num: int) -> BookingConstraintVersion:
        pact = db.query(BookingConstraintVersion).filter(
            BookingConstraintVersion.session_id == session_id,
            BookingConstraintVersion.version == version_num,
        ).first()
        if not pact:
            raise NotFoundError("Constraint version not found.")
        pact.is_approved = True
        pact.approval_source = "patient_explicit_approval"
        db.flush()
        return pact
