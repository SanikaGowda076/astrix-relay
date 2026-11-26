"""Structured AI Intent Interpreter
Parses conversational requests into schema-validated booking intents.
Enforces that model output cannot bypass payment, consent, or reservation rules.
"""
import re
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple
from pydantic import BaseModel, Field

from backend.app.services.ai.safety import SafetyGuard


class DatePreference(BaseModel):
    type: str = "relative_day"  # exact_date, relative_day, any
    value: str = "tomorrow"


class TimeWindow(BaseModel):
    start_local: Optional[str] = None  # "09:00"
    end_local: Optional[str] = None    # "13:00"


class StructuredIntent(BaseModel):
    action: str = Field(default="search_appointments", description="Action to take")
    service_query: Optional[str] = None
    doctor_query: Optional[str] = None
    date_preference: Optional[DatePreference] = None
    time_window: Optional[TimeWindow] = None
    maximum_fee_minor: Optional[int] = None
    currency: str = "INR"
    accessibility_requirements: List[str] = Field(default_factory=list)
    allow_doctor_change: bool = False
    allow_automatic_reschedule: bool = False
    clarification_required: bool = False
    clarification_prompt: Optional[str] = None


class IntentInterpreter:
    @staticmethod
    def interpret(text: str, current_date: Optional[date] = None, lang: str = "en") -> Tuple[Optional[StructuredIntent], Optional[str]]:
        """Interprets patient request with safety checks and deterministic extraction."""
        # 1. Run safety guard
        interrupted, canned_resp = SafetyGuard.inspect_message(text, lang=lang)
        if interrupted:
            return None, canned_resp

        lower = text.lower()
        now_date = current_date or date.today()

        intent = StructuredIntent()

        # Detect service query
        if "clean" in lower:
            intent.service_query = "cleaning"
        elif "root canal" in lower:
            intent.service_query = "root canal"
        elif "consult" in lower or "checkup" in lower or "doctor" in lower:
            intent.service_query = "consultation"

        # Detect doctor query
        if "rao" in lower:
            intent.doctor_query = "Dr. Rao"
        elif "patel" in lower:
            intent.doctor_query = "Dr. Patel"
        elif "seth" in lower:
            intent.doctor_query = "Dr. Seth"

        # Detect date preference
        if "tomorrow" in lower:
            intent.date_preference = DatePreference(type="relative_day", value="tomorrow")
        elif "saturday" in lower:
            intent.date_preference = DatePreference(type="relative_day", value="Saturday")
        elif "sunday" in lower:
            intent.date_preference = DatePreference(type="relative_day", value="Sunday")
        elif "today" in lower:
            intent.date_preference = DatePreference(type="relative_day", value="today")

        # Detect time window
        if "morning" in lower:
            intent.time_window = TimeWindow(start_local="09:00", end_local="12:00")
        elif "afternoon" in lower:
            intent.time_window = TimeWindow(start_local="12:00", end_local="17:00")
        elif "evening" in lower:
            intent.time_window = TimeWindow(start_local="17:00", end_local="20:00")

        # Detect budget limit
        fee_match = re.search(r"(?:under|below|max|budget)\s*(?:rs\.?|inr)?\s*(\d+)", lower)
        if fee_match:
            fee_val = int(fee_match.group(1))
            intent.maximum_fee_minor = fee_val * 100

        # Detect accessibility requirements
        if "wheelchair" in lower:
            intent.accessibility_requirements.append("wheelchair_access")

        # Detect flexibility
        if "any doctor" in lower or "either doctor" in lower:
            intent.allow_doctor_change = True

        return intent, None
