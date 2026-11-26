"""Mock Clinic HTTP Adapter Implementation"""
from datetime import datetime
from typing import Any, Dict, List, Optional
import httpx

from backend.app.adapters.clinics.base import (
    BaseClinicAdapter,
    BusyInterval,
    ClinicBookingRequest,
    ClinicBookingResult,
    ClinicCapabilities,
)
from backend.app.core.errors import (
    ConnectorUnavailableError,
    ExternalOutcomeUnknownError,
    SlotUnavailableError,
)


class MockClinicAdapter(BaseClinicAdapter):
    """Adapter connecting to Mock Clinic REST EMR service."""

    def __init__(self, base_url: str = "http://127.0.0.1:8001", api_key: str = "mock_clinic_secret_key_astrix_2026"):
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.headers = {"X-API-Key": self.api_key}

    def capabilities(self) -> ClinicCapabilities:
        return ClinicCapabilities(
            native_availability=True,
            native_holds=True,
            native_patient_registry=True,
            idempotent_create=True,
            lookup_by_client_reference=True,
            atomic_rescheduling=True,
            cancellation_support=True,
            change_notification_support=False,
        )

    def health_check(self) -> bool:
        try:
            with httpx.Client(timeout=3.0) as client:
                res = client.get(f"{self.base_url}/health")
                return res.status_code == 200
        except Exception:
            return False

    def get_busy_intervals(self, doctor_id: str, start_time: datetime, end_time: datetime) -> List[BusyInterval]:
        try:
            with httpx.Client(timeout=5.0) as client:
                res = client.get(
                    f"{self.base_url}/busy-intervals",
                    headers=self.headers,
                    params={
                        "doctor_id": doctor_id,
                        "start_time": start_time.isoformat(),
                        "end_time": end_time.isoformat(),
                    },
                )
                if res.status_code != 200:
                    raise ConnectorUnavailableError(f"Mock Clinic error: {res.text}")
                data = res.json()
                return [
                    BusyInterval(
                        start_time=datetime.fromisoformat(item["start_time"]),
                        end_time=datetime.fromisoformat(item["end_time"]),
                        reason=item.get("reason"),
                    )
                    for item in data
                ]
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise ConnectorUnavailableError(f"Mock Clinic connection failed: {exc}")

    def hold_slot(self, slot_reference: str, hold_duration_minutes: int) -> Dict[str, Any]:
        try:
            with httpx.Client(timeout=5.0) as client:
                res = client.post(
                    f"{self.base_url}/holds",
                    headers=self.headers,
                    json={
                        "slot_reference": slot_reference,
                        "doctor_id": "doc_unknown",
                        "start_time": datetime.now().isoformat(),
                        "end_time": datetime.now().isoformat(),
                        "hold_duration_minutes": hold_duration_minutes,
                    },
                )
                if res.status_code == 409:
                    raise SlotUnavailableError("External clinic reports slot hold conflict")
                if res.status_code != 200:
                    raise ConnectorUnavailableError(f"Hold creation failed: {res.text}")
                return res.json()
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise ConnectorUnavailableError(f"Mock Clinic hold failed: {exc}")

    def release_hold(self, hold_reference: str) -> bool:
        try:
            with httpx.Client(timeout=5.0) as client:
                res = client.delete(f"{self.base_url}/holds/{hold_reference}", headers=self.headers)
                return res.status_code == 200
        except Exception:
            return False

    def find_or_create_patient(self, name: str, mobile: str, email: Optional[str] = None) -> Dict[str, Any]:
        try:
            with httpx.Client(timeout=5.0) as client:
                res = client.post(
                    f"{self.base_url}/patients",
                    headers=self.headers,
                    json={"name": name, "mobile": mobile, "email": email},
                )
                if res.status_code != 200:
                    raise ConnectorUnavailableError("Patient lookup failed")
                return res.json()
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise ConnectorUnavailableError(f"Mock Clinic patient error: {exc}")

    def confirm_booking(self, request: ClinicBookingRequest, failure_simulation: Optional[str] = None) -> ClinicBookingResult:
        custom_headers = self.headers.copy()
        if failure_simulation:
            custom_headers["X-Simulate-Failure"] = failure_simulation
            
        try:
            with httpx.Client(timeout=4.0) as client:
                res = client.post(
                    f"{self.base_url}/appointments",
                    headers=custom_headers,
                    json={
                        "client_reference": request.client_reference,
                        "patient_id": request.patient_id,
                        "patient_name": request.patient_name,
                        "patient_mobile": request.patient_mobile,
                        "doctor_id": request.doctor_id,
                        "service_id": request.service_id,
                        "start_time": request.start_time.isoformat(),
                        "end_time": request.end_time.isoformat(),
                        "fee_minor": request.fee_minor,
                        "currency": request.currency,
                        "notes": request.notes,
                    },
                )
                if res.status_code == 409:
                    raise SlotUnavailableError("External clinic appointment conflict")
                if res.status_code == 504:
                    # Timeout after write requires reconciliation by client reference
                    raise ExternalOutcomeUnknownError("Timeout received from clinic connector during write")
                if res.status_code != 200:
                    raise ConnectorUnavailableError(f"Clinic appointment creation failed: {res.text}")
                data = res.json()
                return ClinicBookingResult(
                    external_booking_id=data["external_booking_id"],
                    client_reference=data["client_reference"],
                    status=data["status"],
                    start_time=datetime.fromisoformat(data["start_time"]),
                    end_time=datetime.fromisoformat(data["end_time"]),
                    details=data,
                )
        except httpx.TimeoutException:
            # Uncertain outcome! Do NOT blindly retry non-idempotent writes
            raise ExternalOutcomeUnknownError("Gateway timeout communicating with external clinic")
        except httpx.ConnectError as exc:
            raise ConnectorUnavailableError(f"Failed to connect to clinic: {exc}")

    def get_booking(self, booking_id: str) -> Optional[ClinicBookingResult]:
        try:
            with httpx.Client(timeout=4.0) as client:
                res = client.get(f"{self.base_url}/appointments/{booking_id}", headers=self.headers)
                if res.status_code == 404:
                    return None
                if res.status_code != 200:
                    raise ConnectorUnavailableError(f"Get booking error: {res.text}")
                data = res.json()
                return ClinicBookingResult(
                    external_booking_id=data["external_booking_id"],
                    client_reference=data["client_reference"],
                    status=data["status"],
                    start_time=datetime.fromisoformat(data["start_time"]),
                    end_time=datetime.fromisoformat(data["end_time"]),
                    details=data,
                )
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise ConnectorUnavailableError(f"Mock Clinic error: {exc}")

    def find_booking_by_client_reference(self, client_reference: str) -> Optional[ClinicBookingResult]:
        """Critical reconciliation helper for uncertain writes."""
        try:
            with httpx.Client(timeout=4.0) as client:
                res = client.get(f"{self.base_url}/appointments/by-reference/{client_reference}", headers=self.headers)
                if res.status_code == 404:
                    return None
                if res.status_code != 200:
                    raise ConnectorUnavailableError(f"Lookup by reference error: {res.text}")
                data = res.json()
                return ClinicBookingResult(
                    external_booking_id=data["external_booking_id"],
                    client_reference=data["client_reference"],
                    status=data["status"],
                    start_time=datetime.fromisoformat(data["start_time"]),
                    end_time=datetime.fromisoformat(data["end_time"]),
                    details=data,
                )
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise ConnectorUnavailableError(f"Mock Clinic error: {exc}")

    def reschedule_booking(self, booking_id: str, new_start_time: datetime, new_end_time: datetime) -> ClinicBookingResult:
        try:
            with httpx.Client(timeout=5.0) as client:
                res = client.post(
                    f"{self.base_url}/appointments/{booking_id}/reschedule",
                    headers=self.headers,
                    json={"new_start_time": new_start_time.isoformat(), "new_end_time": new_end_time.isoformat()},
                )
                if res.status_code != 200:
                    raise ConnectorUnavailableError(f"Reschedule error: {res.text}")
                data = res.json()
                return ClinicBookingResult(
                    external_booking_id=data["external_booking_id"],
                    client_reference=data["client_reference"],
                    status=data["status"],
                    start_time=datetime.fromisoformat(data["start_time"]),
                    end_time=datetime.fromisoformat(data["end_time"]),
                    details=data,
                )
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise ConnectorUnavailableError(f"Mock Clinic reschedule error: {exc}")

    def cancel_booking(self, booking_id: str, reason: Optional[str] = None) -> bool:
        try:
            with httpx.Client(timeout=5.0) as client:
                res = client.post(
                    f"{self.base_url}/appointments/{booking_id}/cancel",
                    headers=self.headers,
                    json={"reason": reason or "Cancelled by patient"},
                )
                return res.status_code == 200
        except Exception:
            return False
