"""Clinic Adapter Interface and Capabilities Contract"""
from abc import ABC, abstractmethod
from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class ClinicCapabilities(BaseModel):
    native_availability: bool = Field(description="Whether the clinic system natively calculates slot availability.")
    native_holds: bool = Field(description="Whether the clinic system natively supports atomic slot reservations/holds.")
    native_patient_registry: bool = Field(description="Whether the clinic maintains its own patient master registry.")
    idempotent_create: bool = Field(description="Whether appointment creation supports idempotency keys.")
    lookup_by_client_reference: bool = Field(description="Whether appointments can be looked up by external client reference.")
    atomic_rescheduling: bool = Field(description="Whether slot rescheduling is executed atomically in one transaction.")
    cancellation_support: bool = Field(description="Whether appointment cancellation is supported.")
    change_notification_support: bool = Field(description="Whether external change webhooks/notifications are emitted.")


class BusyInterval(BaseModel):
    start_time: datetime
    end_time: datetime
    reason: Optional[str] = None


class SlotQuote(BaseModel):
    slot_reference: str
    doctor_id: str
    service_id: str
    start_time: datetime
    end_time: datetime
    timezone: str = "Asia/Kolkata"
    fee_minor: int
    currency: str = "INR"


class ClinicBookingRequest(BaseModel):
    client_reference: str
    patient_id: str
    patient_name: str
    patient_mobile: str
    patient_email: Optional[str] = None
    doctor_id: str
    service_id: str
    start_time: datetime
    end_time: datetime
    fee_minor: int
    currency: str = "INR"
    notes: Optional[str] = None


class ClinicBookingResult(BaseModel):
    external_booking_id: str
    client_reference: str
    status: str
    start_time: datetime
    end_time: datetime
    details: Optional[Dict[str, Any]] = None


class BaseClinicAdapter(ABC):
    """Abstract interface that all clinic adapters (Mock Clinic, Google Calendar, etc.) must implement."""

    @abstractmethod
    def capabilities(self) -> ClinicCapabilities:
        """Returns the capabilities of this clinic integration."""
        pass

    @abstractmethod
    def get_busy_intervals(self, doctor_id: str, start_time: datetime, end_time: datetime) -> List[BusyInterval]:
        """Retrieves busy intervals for a doctor in the given window."""
        pass

    @abstractmethod
    def hold_slot(self, slot_reference: str, hold_duration_minutes: int) -> Dict[str, Any]:
        """Holds a slot if natively supported; raises capability error if unsupported."""
        pass

    @abstractmethod
    def release_hold(self, hold_reference: str) -> bool:
        """Releases a previously held slot."""
        pass

    @abstractmethod
    def find_or_create_patient(self, name: str, mobile: str, email: Optional[str] = None) -> Dict[str, Any]:
        """Finds or creates patient record in clinic system."""
        pass

    @abstractmethod
    def confirm_booking(self, request: ClinicBookingRequest) -> ClinicBookingResult:
        """Confirms an appointment creation in clinic system."""
        pass

    @abstractmethod
    def get_booking(self, booking_id: str) -> Optional[ClinicBookingResult]:
        """Looks up a booking by clinic's internal ID."""
        pass

    @abstractmethod
    def find_booking_by_client_reference(self, client_reference: str) -> Optional[ClinicBookingResult]:
        """Looks up a booking by our stable client reference."""
        pass

    @abstractmethod
    def reschedule_booking(self, booking_id: str, new_start_time: datetime, new_end_time: datetime) -> ClinicBookingResult:
        """Reschedules an existing booking."""
        pass

    @abstractmethod
    def cancel_booking(self, booking_id: str, reason: Optional[str] = None) -> bool:
        """Cancels a booking."""
        pass

    @abstractmethod
    def health_check(self) -> bool:
        """Verifies connection health to the clinic system."""
        pass
