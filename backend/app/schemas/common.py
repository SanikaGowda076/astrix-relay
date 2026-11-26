"""Common and Domain Pydantic Schemas"""
from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class ErrorDetail(BaseModel):
    code: str
    message: str
    retryable: bool = False
    details: Dict[str, Any] = Field(default_factory=dict)


class ErrorResponse(BaseModel):
    error: ErrorDetail
    request_id: str = "req_default"


class ClinicPublicResponse(BaseModel):
    id: str
    slug: str
    name: str
    timezone: str
    contact_email: str
    contact_phone: str
    address: Optional[str] = None


class DoctorPublicResponse(BaseModel):
    id: str
    public_id: str
    name: str
    specialization: str
    bio: Optional[str] = None
    languages: str = "en,hi"


class ServicePublicResponse(BaseModel):
    id: str
    public_id: str
    name: str
    description: Optional[str] = None
    duration_minutes: int
    price_minor: int
    currency: str


class BookingSessionCreateRequest(BaseModel):
    clinic_slug: str
    channel: str = "web_widget"


class BookingSessionResponse(BaseModel):
    id: str
    public_id: str
    clinic_id: str
    state: str
    channel: str
    patient_mobile: Optional[str] = None
    patient_name: Optional[str] = None
    is_consent_given: bool
    is_identity_verified: bool
    current_reservation_id: Optional[str] = None
    current_payment_id: Optional[str] = None
    created_at: datetime
    expires_at: datetime


class ConsentRequest(BaseModel):
    consent_type: str = "booking_terms_and_data_privacy"


class MessageRequest(BaseModel):
    message: str
    lang: str = "en"


class HoldCreateRequest(BaseModel):
    slot_token: str


class OtpSendRequest(BaseModel):
    mobile: str
    name: Optional[str] = None


class OtpVerifyRequest(BaseModel):
    code: str


class CheckoutVerificationRequest(BaseModel):
    session_id: str
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str


class RescheduleQuoteRequest(BaseModel):
    new_slot_token: str


class RescheduleExecuteRequest(BaseModel):
    new_slot_token: str


class CancellationExecuteRequest(BaseModel):
    reason: Optional[str] = "Patient requested cancellation"
