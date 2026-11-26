"""AI Intent Interpretation, Safety Boundaries, and FlexMap Tests"""
from datetime import date, timedelta
import pytest

from backend.app.services.ai.flexmap import FlexMapEngine
from backend.app.services.ai.intent_interpreter import IntentInterpreter
from backend.app.services.ai.safety import SafetyGuard
from backend.app.services.booking.session_service import SessionService


def test_emergency_phrase_interruption():
    interrupted, response = SafetyGuard.inspect_message("I am having severe chest pain and difficulty breathing")
    assert interrupted is True
    assert "CRITICAL MEDICAL NOTICE" in response
    assert "112" in response


def test_emergency_hindi_interruption():
    interrupted, response = SafetyGuard.inspect_message("मुझे सीने में दर्द हो रहा है", lang="hi")
    assert interrupted is True
    assert "आपातकालीन सूचना" in response


def test_medical_advice_boundary():
    interrupted, response = SafetyGuard.inspect_message("What medicine should I take for tooth infection?")
    assert interrupted is True
    assert "strictly an appointment booking assistant" in response


def test_flexmap_alternative_generation_and_budget_protection(db):
    session = SessionService.create_session(db, clinic_id="test_clinic_1")
    SessionService.record_consent(db, session_id=session.id)

    target_date = date(2026, 12, 4)
    # Search with budget 40000 minor (400 INR). Our service is 50000 minor (500 INR).
    # FlexMap MUST NOT return an alternative exceeding budget!
    alternatives = FlexMapEngine.explore_alternatives(
        db=db,
        session_id=session.id,
        target_date=target_date,
        service_id="srv_1",
        preferred_doctor_id="doc_1",
        max_budget_minor=40000,
    )
    # All returned slots must respect the budget
    for alt in alternatives:
        assert alt["matching_slot"]["fee_minor"] <= 40000

    # Search with sufficient budget -> returns alternatives requiring approval
    valid_alternatives = FlexMapEngine.explore_alternatives(
        db=db,
        session_id=session.id,
        target_date=target_date,
        service_id="srv_1",
        preferred_doctor_id="doc_1",
        max_budget_minor=60000,
    )
    if valid_alternatives:
        first = valid_alternatives[0]
        assert first["approval_required"] is True
        assert "approval_token" in first
        assert "proposed_version" in first
