"""Mock Clinic REST Service (Development & Testing Mock Software)
Provides an external clinic management system simulator with persistent storage and failure simulation controls.
"""
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from fastapi import FastAPI, Header, HTTPException, Query, Response, status
from pydantic import BaseModel, Field

app = FastAPI(
    title="ASTRIX Mock Clinic EMR Service",
    description="Mock Clinic REST service for development, testing, and failure simulation.",
    version="1.0.0",
)

# In-memory / persisted dictionary storage for mock EMR data
MOCK_DOCTORS = {
    "doc_smile_1": {"id": "doc_smile_1", "name": "Dr. Aarav Patel", "specialization": "General Dentistry"},
    "doc_smile_2": {"id": "doc_smile_2", "name": "Dr. Ananya Rao", "specialization": "Orthodontics"},
    "doc_harbour_1": {"id": "doc_harbour_1", "name": "Dr. Vikram Seth", "specialization": "Family Medicine"},
}

MOCK_SERVICES = {
    "srv_dental_clean": {"id": "srv_dental_clean", "name": "Dental Cleaning", "duration_minutes": 30, "price_minor": 50000, "currency": "INR"},
    "srv_dental_root": {"id": "srv_dental_root", "name": "Root Canal Treatment", "duration_minutes": 60, "price_minor": 250000, "currency": "INR"},
    "srv_general_consult": {"id": "srv_general_consult", "name": "General Health Consultation", "duration_minutes": 20, "price_minor": 40000, "currency": "INR"},
}

MOCK_PATIENTS: Dict[str, Dict[str, Any]] = {}
MOCK_HOLDS: Dict[str, Dict[str, Any]] = {}
MOCK_APPOINTMENTS: Dict[str, Dict[str, Any]] = {}
MOCK_APPOINTMENTS_BY_REF: Dict[str, str] = {}


class PatientCreateRequest(BaseModel):
    name: str
    mobile: str
    email: Optional[str] = None


class HoldRequest(BaseModel):
    slot_reference: str
    doctor_id: str
    start_time: str
    end_time: str
    hold_duration_minutes: int = 15


class AppointmentCreateRequest(BaseModel):
    client_reference: str
    patient_id: str
    patient_name: str
    patient_mobile: str
    doctor_id: str
    service_id: str
    start_time: str
    end_time: str
    fee_minor: int
    currency: str = "INR"
    notes: Optional[str] = None


def check_auth(x_api_key: Optional[str] = Header(None)):
    if x_api_key != "mock_clinic_secret_key_astrix_2026":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid Mock Clinic API Key")


def evaluate_failure_simulation(simulation_header: Optional[str]):
    """Simulates development failure scenarios based on header."""
    if not simulation_header:
        return
    if simulation_header == "connector_unavailable":
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Simulated clinic connector outage")
    elif simulation_header == "timeout_before_write":
        time.sleep(2.5)
        raise HTTPException(status_code=status.HTTP_504_GATEWAY_TIMEOUT, detail="Simulated gateway timeout before write")
    elif simulation_header == "slot_conflict":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Simulated external slot conflict")


@app.get("/health")
def health():
    return {"status": "ok", "service": "ASTRIX Mock Clinic EMR Service", "timestamp": datetime.now(timezone.utc).isoformat()}


@app.get("/doctors")
def list_doctors(auth: Optional[str] = Header(None, alias="X-API-Key")):
    check_auth(auth)
    return list(MOCK_DOCTORS.values())


@app.get("/services")
def list_services(auth: Optional[str] = Header(None, alias="X-API-Key")):
    check_auth(auth)
    return list(MOCK_SERVICES.values())


@app.post("/patients")
def find_or_create_patient(req: PatientCreateRequest, auth: Optional[str] = Header(None, alias="X-API-Key")):
    check_auth(auth)
    for p in MOCK_PATIENTS.values():
        if p["mobile"] == req.mobile:
            return p
    pat_id = f"mock_pat_{uuid.uuid4().hex[:8]}"
    patient_record = {
        "id": pat_id,
        "name": req.name,
        "mobile": req.mobile,
        "email": req.email,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    MOCK_PATIENTS[pat_id] = patient_record
    return patient_record


@app.get("/busy-intervals")
def get_busy_intervals(
    doctor_id: str,
    start_time: str,
    end_time: str,
    auth: Optional[str] = Header(None, alias="X-API-Key"),
    x_simulate_failure: Optional[str] = Header(None),
):
    check_auth(auth)
    evaluate_failure_simulation(x_simulate_failure)
    
    intervals = []
    for apt in MOCK_APPOINTMENTS.values():
        if apt["doctor_id"] == doctor_id and apt["status"] != "CANCELLED":
            intervals.append({
                "start_time": apt["start_time"],
                "end_time": apt["end_time"],
                "reason": "Appointment",
            })
    return intervals


@app.post("/holds")
def create_hold(
    req: HoldRequest,
    auth: Optional[str] = Header(None, alias="X-API-Key"),
    x_simulate_failure: Optional[str] = Header(None),
):
    check_auth(auth)
    evaluate_failure_simulation(x_simulate_failure)

    hold_id = f"mock_hld_{uuid.uuid4().hex[:8]}"
    hold_data = {
        "hold_reference": hold_id,
        "slot_reference": req.slot_reference,
        "doctor_id": req.doctor_id,
        "start_time": req.start_time,
        "end_time": req.end_time,
        "expires_in_seconds": req.hold_duration_minutes * 60,
        "status": "HELD",
    }
    MOCK_HOLDS[hold_id] = hold_data
    return hold_data


@app.delete("/holds/{hold_reference}")
def release_hold(hold_reference: str, auth: Optional[str] = Header(None, alias="X-API-Key")):
    check_auth(auth)
    if hold_reference in MOCK_HOLDS:
        del MOCK_HOLDS[hold_reference]
        return {"released": True}
    return {"released": False}


@app.post("/appointments")
def create_appointment(
    req: AppointmentCreateRequest,
    auth: Optional[str] = Header(None, alias="X-API-Key"),
    x_simulate_failure: Optional[str] = Header(None),
):
    check_auth(auth)
    
    # Check idempotency by client_reference
    if req.client_reference in MOCK_APPOINTMENTS_BY_REF:
        existing_id = MOCK_APPOINTMENTS_BY_REF[req.client_reference]
        return MOCK_APPOINTMENTS[existing_id]

    evaluate_failure_simulation(x_simulate_failure)

    apt_id = f"mock_apt_{uuid.uuid4().hex[:8]}"
    appointment = {
        "external_booking_id": apt_id,
        "client_reference": req.client_reference,
        "patient_id": req.patient_id,
        "patient_name": req.patient_name,
        "doctor_id": req.doctor_id,
        "service_id": req.service_id,
        "start_time": req.start_time,
        "end_time": req.end_time,
        "fee_minor": req.fee_minor,
        "currency": req.currency,
        "status": "CONFIRMED",
        "notes": req.notes,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    
    # Store write
    MOCK_APPOINTMENTS[apt_id] = appointment
    MOCK_APPOINTMENTS_BY_REF[req.client_reference] = apt_id

    # If timeout_after_write was simulated, raise after saving
    if x_simulate_failure == "timeout_after_write":
        time.sleep(1.0)
        raise HTTPException(status_code=status.HTTP_504_GATEWAY_TIMEOUT, detail="Simulated timeout after successful write")

    return appointment


@app.get("/appointments/{appointment_id}")
def get_appointment(appointment_id: str, auth: Optional[str] = Header(None, alias="X-API-Key")):
    check_auth(auth)
    if appointment_id not in MOCK_APPOINTMENTS:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found")
    return MOCK_APPOINTMENTS[appointment_id]


@app.get("/appointments/by-reference/{client_reference}")
def get_appointment_by_reference(client_reference: str, auth: Optional[str] = Header(None, alias="X-API-Key")):
    check_auth(auth)
    if client_reference not in MOCK_APPOINTMENTS_BY_REF:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found for client reference")
    apt_id = MOCK_APPOINTMENTS_BY_REF[client_reference]
    return MOCK_APPOINTMENTS[apt_id]


@app.post("/appointments/{appointment_id}/reschedule")
def reschedule_appointment(
    appointment_id: str,
    payload: Dict[str, str],
    auth: Optional[str] = Header(None, alias="X-API-Key"),
    x_simulate_failure: Optional[str] = Header(None),
):
    check_auth(auth)
    if x_simulate_failure == "reschedule_failed":
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Simulated reschedule failure")
    if appointment_id not in MOCK_APPOINTMENTS:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found")
    
    apt = MOCK_APPOINTMENTS[appointment_id]
    apt["start_time"] = payload["new_start_time"]
    apt["end_time"] = payload["new_end_time"]
    apt["status"] = "RESCHEDULED"
    return apt


@app.post("/appointments/{appointment_id}/cancel")
def cancel_appointment(
    appointment_id: str,
    auth: Optional[str] = Header(None, alias="X-API-Key"),
    x_simulate_failure: Optional[str] = Header(None),
):
    check_auth(auth)
    if x_simulate_failure == "cancel_failed":
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Simulated cancellation failure")
    if appointment_id not in MOCK_APPOINTMENTS:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found")
    
    apt = MOCK_APPOINTMENTS[appointment_id]
    apt["status"] = "CANCELLED"
    return {"cancelled": True, "appointment_id": appointment_id}
