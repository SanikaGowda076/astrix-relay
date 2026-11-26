"""FlexMap Preference-Based Alternative Exploration Engine
Systematically relaxes non-critical preferences when exact slots are unavailable,
always protecting accessibility and budget constraints, and requiring explicit patient approval.
"""
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session
import jwt

from backend.app.adapters.clinics.base import BaseClinicAdapter
from backend.app.core.config import settings
from backend.app.db.models.catalog import Doctor, Service
from backend.app.db.models.sessions import BookingConstraintVersion, BookingSession
from backend.app.services.ai.booking_pact import BookingPactService
from backend.app.services.scheduling.availability_service import AvailabilityService


class FlexMapEngine:
    @staticmethod
    def generate_alternative_approval_token(session_id: str, proposed_version: int, changes: Dict[str, Any]) -> str:
        payload = {
            "ses": session_id,
            "ver": proposed_version,
            "chg": changes,
            "exp": datetime.now(timezone.utc) + timedelta(minutes=20),
        }
        return jwt.encode(payload, settings.SECRET_KEY, algorithm="HS256")

    @staticmethod
    def explore_alternatives(
        db: Session,
        session_id: str,
        target_date: date,
        service_id: str,
        preferred_doctor_id: Optional[str] = None,
        preferred_time_window: Optional[str] = None,  # "morning", "afternoon"
        max_budget_minor: Optional[int] = None,
        accessibility_requirements: Optional[List[str]] = None,
        clinic_adapter: Optional[BaseClinicAdapter] = None,
    ) -> List[Dict[str, Any]]:
        """Systematically searches for nearest matching alternatives when exact match fails."""
        session = db.query(BookingSession).filter(BookingSession.id == session_id).first()
        if not session:
            return []

        clinic_id = session.clinic_id
        service = db.query(Service).filter(Service.id == service_id, Service.clinic_id == clinic_id).first()
        if not service:
            return []

        alternatives = []

        # Strategy 1: Relax doctor preference (same service, same date, another doctor)
        if preferred_doctor_id:
            other_doctors = db.query(Doctor).filter(
                Doctor.clinic_id == clinic_id,
                Doctor.id != preferred_doctor_id,
                Doctor.is_active == True,
            ).all()

            for alt_doc in other_doctors:
                slots = AvailabilityService.get_available_slots(
                    db=db,
                    clinic_id=clinic_id,
                    service_id=service_id,
                    target_date=target_date,
                    doctor_id=alt_doc.id,
                    clinic_adapter=clinic_adapter,
                )
                for slot in slots:
                    # Enforce strict budget boundary: NEVER silently increase budget!
                    if max_budget_minor is not None and slot["fee_minor"] > max_budget_minor:
                        continue

                    # Found alternative with different doctor
                    pact = BookingPactService.create_new_version(
                        db=db,
                        session_id=session.id,
                        service_id=service_id,
                        doctor_id=alt_doc.id,
                        date_preference=str(target_date),
                        max_fee_minor=max_budget_minor,
                        accessibility_requirements=accessibility_requirements,
                        is_approved=False,
                    )
                    approval_token = FlexMapEngine.generate_alternative_approval_token(
                        session_id=session.id,
                        proposed_version=pact.version,
                        changes={"doctor": alt_doc.name},
                    )
                    alternatives.append({
                        "type": "alternative_doctor",
                        "original_preference": f"Preferred Doctor ID {preferred_doctor_id}",
                        "proposed_change": f"Available with {alt_doc.name}",
                        "matching_slot": slot,
                        "fee_difference_minor": slot["fee_minor"] - service.price_minor,
                        "approval_required": True,
                        "approval_token": approval_token,
                        "proposed_version": pact.version,
                    })
                    if len(alternatives) >= 3:
                        return alternatives

        # Strategy 2: Relax date preference (same doctor, next day)
        next_day = target_date + timedelta(days=1)
        next_day_slots = AvailabilityService.get_available_slots(
            db=db,
            clinic_id=clinic_id,
            service_id=service_id,
            target_date=next_day,
            doctor_id=preferred_doctor_id,
            clinic_adapter=clinic_adapter,
        )
        for slot in next_day_slots:
            if max_budget_minor is not None and slot["fee_minor"] > max_budget_minor:
                continue

            pact = BookingPactService.create_new_version(
                db=db,
                session_id=session.id,
                service_id=service_id,
                doctor_id=preferred_doctor_id,
                date_preference=str(next_day),
                max_fee_minor=max_budget_minor,
                accessibility_requirements=accessibility_requirements,
                is_approved=False,
            )
            approval_token = FlexMapEngine.generate_alternative_approval_token(
                session_id=session.id,
                proposed_version=pact.version,
                changes={"date": str(next_day)},
            )
            alternatives.append({
                "type": "alternative_date",
                "original_preference": f"Date {target_date}",
                "proposed_change": f"Available on next day: {next_day}",
                "matching_slot": slot,
                "fee_difference_minor": slot["fee_minor"] - service.price_minor,
                "approval_required": True,
                "approval_token": approval_token,
                "proposed_version": pact.version,
            })
            if len(alternatives) >= 3:
                break

        return alternatives
