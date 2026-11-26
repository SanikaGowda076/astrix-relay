"""Google Calendar Clinic Adapter Implementation
Uses official Google Calendar v3 REST API endpoints with OAuth2 token refresh,
freeBusy queries, and metadata-backed event management.
"""
from datetime import datetime, timezone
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
    AstrixError,
    ConnectorUnavailableError,
    ExternalOutcomeUnknownError,
    SlotUnavailableError,
)


class GoogleCalendarAdapter(BaseClinicAdapter):
    """Integrates with Google Calendar API v3.
    
    Documentation:
    - No native patient registry.
    - No native atomic slot holds (holds must be managed locally).
    - Uses freebusy queries for busy intervals.
    - Uses extendedProperties.private for client references and reconciliation.
    """

    GOOGLE_API_BASE = "https://www.googleapis.com/calendar/v3"
    GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"

    def __init__(
        self,
        calendar_id: str,
        access_token: Optional[str] = None,
        refresh_token: Optional[str] = None,
        client_id: Optional[str] = None,
        client_secret: Optional[str] = None,
        is_demo: bool = False,
    ):
        self.calendar_id = calendar_id
        self.access_token = access_token
        self.refresh_token = refresh_token
        self.client_id = client_id
        self.client_secret = client_secret
        self.is_demo = is_demo
        self._demo_events: Dict[str, Dict[str, Any]] = {}

    def capabilities(self) -> ClinicCapabilities:
        return ClinicCapabilities(
            native_availability=True,
            native_holds=False,          # Google Calendar does not support atomic holds natively
            native_patient_registry=False, # Google Calendar is not an EMR/patient registry
            idempotent_create=False,     # Standard Google Calendar API insert is not idempotent
            lookup_by_client_reference=True,
            atomic_rescheduling=False,
            cancellation_support=True,
            change_notification_support=True,
        )

    def refresh_access_token(self) -> str:
        """Refreshes expired OAuth2 access token."""
        if not self.refresh_token or not self.client_id or not self.client_secret:
            raise ConnectorUnavailableError("Google Calendar credentials incomplete for token refresh.")

        try:
            with httpx.Client(timeout=5.0) as client:
                res = client.post(
                    self.GOOGLE_TOKEN_URL,
                    data={
                        "client_id": self.client_id,
                        "client_secret": self.client_secret,
                        "refresh_token": self.refresh_token,
                        "grant_type": "refresh_token",
                    },
                )
                if res.status_code != 200:
                    raise ConnectorUnavailableError(f"OAuth token refresh failed: {res.text}")
                data = res.json()
                self.access_token = data["access_token"]
                return self.access_token
        except httpx.RequestError as exc:
            raise ConnectorUnavailableError(f"Token refresh connection error: {exc}")

    def _get_headers(self) -> Dict[str, str]:
        return {
            "Authorization": f"Bearer {self.access_token}",
            "Content-Type": "application/json",
        }

    def health_check(self) -> bool:
        if self.is_demo:
            return True
        if not self.access_token:
            return False
        try:
            with httpx.Client(timeout=4.0) as client:
                res = client.get(
                    f"{self.GOOGLE_API_BASE}/calendars/{self.calendar_id}",
                    headers=self._get_headers(),
                )
                return res.status_code == 200
        except Exception:
            return False

    def get_busy_intervals(self, doctor_id: str, start_time: datetime, end_time: datetime) -> List[BusyInterval]:
        if self.is_demo:
            intervals = []
            for ev in self._demo_events.values():
                if ev["status"] != "cancelled":
                    intervals.append(BusyInterval(
                        start_time=ev["start"],
                        end_time=ev["end"],
                        reason="Google Calendar Busy",
                    ))
            return intervals

        payload = {
            "timeMin": start_time.isoformat(),
            "timeMax": end_time.isoformat(),
            "items": [{"id": self.calendar_id}],
        }
        try:
            with httpx.Client(timeout=5.0) as client:
                res = client.post(
                    f"{self.GOOGLE_API_BASE}/freeBusy",
                    headers=self._get_headers(),
                    json=payload,
                )
                if res.status_code == 401 and self.refresh_token:
                    self.refresh_access_token()
                    res = client.post(f"{self.GOOGLE_API_BASE}/freeBusy", headers=self._get_headers(), json=payload)

                if res.status_code != 200:
                    raise ConnectorUnavailableError(f"Google freeBusy query failed: {res.text}")

                data = res.json()
                calendar_busy = data.get("calendars", {}).get(self.calendar_id, {}).get("busy", [])
                return [
                    BusyInterval(
                        start_time=datetime.fromisoformat(b["start"].replace("Z", "+00:00")),
                        end_time=datetime.fromisoformat(b["end"].replace("Z", "+00:00")),
                        reason="Busy (Google Calendar)",
                    )
                    for b in calendar_busy
                ]
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            raise ConnectorUnavailableError(f"Google Calendar connection failed: {exc}")

    def hold_slot(self, slot_reference: str, hold_duration_minutes: int) -> Dict[str, Any]:
        # Google Calendar does not support native atomic slot holds
        raise AstrixError(
            code="UNSUPPORTED_OPERATION",
            message="Google Calendar does not support native slot holds. Use ASTRIX local reservation service.",
            status_code=422,
        )

    def release_hold(self, hold_reference: str) -> bool:
        return True

    def find_or_create_patient(self, name: str, mobile: str, email: Optional[str] = None) -> Dict[str, Any]:
        # Google Calendar is not an EMR; returning opaque patient representation
        return {"id": f"gcal_patient_{mobile[-4:]}", "name": name, "mobile": mobile, "email": email}

    def confirm_booking(self, request: ClinicBookingRequest) -> ClinicBookingResult:
        if self.is_demo:
            event_id = f"gcal_ev_{len(self._demo_events) + 1}"
            self._demo_events[event_id] = {
                "id": event_id,
                "client_reference": request.client_reference,
                "start": request.start_time,
                "end": request.end_time,
                "status": "confirmed",
            }
            return ClinicBookingResult(
                external_booking_id=event_id,
                client_reference=request.client_reference,
                status="CONFIRMED",
                start_time=request.start_time,
                end_time=request.end_time,
                details={"event_id": event_id, "mode": "demo_google_calendar"},
            )

        # Minimized event metadata to protect patient privacy
        event_body = {
            "summary": "ASTRIX Medical Consultation",
            "description": f"Protected Appointment - Ref: {request.client_reference}",
            "start": {"dateTime": request.start_time.isoformat()},
            "end": {"dateTime": request.end_time.isoformat()},
            "extendedProperties": {
                "private": {
                    "client_reference": request.client_reference,
                    "service_id": request.service_id,
                    "doctor_id": request.doctor_id,
                }
            },
        }

        try:
            with httpx.Client(timeout=6.0) as client:
                res = client.post(
                    f"{self.GOOGLE_API_BASE}/calendars/{self.calendar_id}/events",
                    headers=self._get_headers(),
                    json=event_body,
                )
                if res.status_code == 401 and self.refresh_token:
                    self.refresh_access_token()
                    res = client.post(
                        f"{self.GOOGLE_API_BASE}/calendars/{self.calendar_id}/events",
                        headers=self._get_headers(),
                        json=event_body,
                    )

                if res.status_code not in (200, 201):
                    raise ConnectorUnavailableError(f"Failed to create Google Calendar event: {res.text}")

                data = res.json()
                return ClinicBookingResult(
                    external_booking_id=data["id"],
                    client_reference=request.client_reference,
                    status="CONFIRMED",
                    start_time=request.start_time,
                    end_time=request.end_time,
                    details=data,
                )
        except httpx.TimeoutException:
            # Uncertain outcome! Must reconcile before retrying
            raise ExternalOutcomeUnknownError("Timeout connecting to Google Calendar during event creation")
        except httpx.ConnectError as exc:
            raise ConnectorUnavailableError(f"Google Calendar connection failed: {exc}")

    def get_booking(self, booking_id: str) -> Optional[ClinicBookingResult]:
        if self.is_demo:
            ev = self._demo_events.get(booking_id)
            if not ev:
                return None
            return ClinicBookingResult(
                external_booking_id=booking_id,
                client_reference=ev["client_reference"],
                status="CONFIRMED" if ev["status"] != "cancelled" else "CANCELLED",
                start_time=ev["start"],
                end_time=ev["end"],
            )

        try:
            with httpx.Client(timeout=4.0) as client:
                res = client.get(
                    f"{self.GOOGLE_API_BASE}/calendars/{self.calendar_id}/events/{booking_id}",
                    headers=self._get_headers(),
                )
                if res.status_code == 404:
                    return None
                if res.status_code != 200:
                    raise ConnectorUnavailableError(f"Failed to fetch Google event: {res.text}")
                data = res.json()
                priv = data.get("extendedProperties", {}).get("private", {})
                start_dt = datetime.fromisoformat(data["start"]["dateTime"].replace("Z", "+00:00"))
                end_dt = datetime.fromisoformat(data["end"]["dateTime"].replace("Z", "+00:00"))
                return ClinicBookingResult(
                    external_booking_id=data["id"],
                    client_reference=priv.get("client_reference", ""),
                    status="CANCELLED" if data.get("status") == "cancelled" else "CONFIRMED",
                    start_time=start_dt,
                    end_time=end_dt,
                    details=data,
                )
        except Exception as exc:
            raise ConnectorUnavailableError(f"Google Calendar get_booking error: {exc}")

    def find_booking_by_client_reference(self, client_reference: str) -> Optional[ClinicBookingResult]:
        if self.is_demo:
            for ev in self._demo_events.values():
                if ev.get("client_reference") == client_reference:
                    return ClinicBookingResult(
                        external_booking_id=ev["id"],
                        client_reference=client_reference,
                        status="CONFIRMED" if ev["status"] != "cancelled" else "CANCELLED",
                        start_time=ev["start"],
                        end_time=ev["end"],
                    )
            return None

        try:
            with httpx.Client(timeout=5.0) as client:
                res = client.get(
                    f"{self.GOOGLE_API_BASE}/calendars/{self.calendar_id}/events",
                    headers=self._get_headers(),
                    params={"privateExtendedProperty": f"client_reference={client_reference}"},
                )
                if res.status_code != 200:
                    return None
                items = res.json().get("items", [])
                if not items:
                    return None
                data = items[0]
                start_dt = datetime.fromisoformat(data["start"]["dateTime"].replace("Z", "+00:00"))
                end_dt = datetime.fromisoformat(data["end"]["dateTime"].replace("Z", "+00:00"))
                return ClinicBookingResult(
                    external_booking_id=data["id"],
                    client_reference=client_reference,
                    status="CANCELLED" if data.get("status") == "cancelled" else "CONFIRMED",
                    start_time=start_dt,
                    end_time=end_dt,
                    details=data,
                )
        except Exception:
            return None

    def reschedule_booking(self, booking_id: str, new_start_time: datetime, new_end_time: datetime) -> ClinicBookingResult:
        if self.is_demo:
            ev = self._demo_events.get(booking_id)
            if not ev:
                raise ConnectorUnavailableError("Demo event not found")
            ev["start"] = new_start_time
            ev["end"] = new_end_time
            return ClinicBookingResult(
                external_booking_id=booking_id,
                client_reference=ev["client_reference"],
                status="CONFIRMED",
                start_time=new_start_time,
                end_time=new_end_time,
            )

        patch_body = {
            "start": {"dateTime": new_start_time.isoformat()},
            "end": {"dateTime": new_end_time.isoformat()},
        }
        try:
            with httpx.Client(timeout=5.0) as client:
                res = client.patch(
                    f"{self.GOOGLE_API_BASE}/calendars/{self.calendar_id}/events/{booking_id}",
                    headers=self._get_headers(),
                    json=patch_body,
                )
                if res.status_code != 200:
                    raise ConnectorUnavailableError(f"Failed to reschedule Google event: {res.text}")
                data = res.json()
                priv = data.get("extendedProperties", {}).get("private", {})
                return ClinicBookingResult(
                    external_booking_id=data["id"],
                    client_reference=priv.get("client_reference", ""),
                    status="CONFIRMED",
                    start_time=new_start_time,
                    end_time=new_end_time,
                    details=data,
                )
        except Exception as exc:
            raise ConnectorUnavailableError(f"Google Calendar reschedule error: {exc}")

    def cancel_booking(self, booking_id: str, reason: Optional[str] = None) -> bool:
        if self.is_demo:
            if booking_id in self._demo_events:
                self._demo_events[booking_id]["status"] = "cancelled"
                return True
            return False

        try:
            with httpx.Client(timeout=4.0) as client:
                res = client.delete(
                    f"{self.GOOGLE_API_BASE}/calendars/{self.calendar_id}/events/{booking_id}",
                    headers=self._get_headers(),
                )
                return res.status_code in (200, 204)
        except Exception:
            return False
