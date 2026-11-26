"""ASTRIX Relay Typed Application Errors and Exception Handlers"""
from typing import Any, Dict, Optional
from fastapi import HTTPException, status
from fastapi.responses import JSONResponse


class AstrixError(Exception):
    """Base exception for all ASTRIX Relay domain errors."""
    def __init__(
        self,
        code: str,
        message: str,
        status_code: int = status.HTTP_400_BAD_REQUEST,
        retryable: bool = False,
        details: Optional[Dict[str, Any]] = None,
    ):
        self.code = code
        self.message = message
        self.status_code = status_code
        self.retryable = retryable
        self.details = details or {}
        super().__init__(message)


class ConsentRequiredError(AstrixError):
    def __init__(self, message: str = "Explicit patient consent is required before proceeding."):
        super().__init__(code="CONSENT_REQUIRED", message=message, status_code=status.HTTP_403_FORBIDDEN)


class VerificationRequiredError(AstrixError):
    def __init__(self, message: str = "Patient identity verification via OTP is required."):
        super().__init__(code="VERIFICATION_REQUIRED", message=message, status_code=status.HTTP_403_FORBIDDEN)


class OtpExpiredError(AstrixError):
    def __init__(self, message: str = "The OTP challenge has expired. Please request a new code."):
        super().__init__(code="OTP_EXPIRED", message=message, status_code=status.HTTP_400_BAD_REQUEST)


class OtpAttemptsExceededError(AstrixError):
    def __init__(self, message: str = "Maximum OTP verification attempts exceeded. Please request a new code."):
        super().__init__(code="OTP_ATTEMPTS_EXCEEDED", message=message, status_code=status.HTTP_429_TOO_MANY_REQUESTS)


class RateLimitedError(AstrixError):
    def __init__(self, message: str = "Too many requests. Please wait before retrying.", retryable: bool = True):
        super().__init__(code="RATE_LIMITED", message=message, status_code=status.HTTP_429_TOO_MANY_REQUESTS, retryable=retryable)


class SlotUnavailableError(AstrixError):
    def __init__(self, message: str = "This slot is no longer available."):
        super().__init__(code="SLOT_UNAVAILABLE", message=message, status_code=status.HTTP_409_CONFLICT, retryable=False)


class HoldExpiredError(AstrixError):
    def __init__(self, message: str = "Your temporary slot hold has expired."):
        super().__init__(code="HOLD_EXPIRED", message=message, status_code=status.HTTP_410_GONE)


class PreferenceApprovalRequiredError(AstrixError):
    def __init__(self, message: str = "This alternative requires explicit patient approval.", details: Optional[Dict[str, Any]] = None):
        super().__init__(code="PREFERENCE_APPROVAL_REQUIRED", message=message, status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, details=details)


class PaymentPendingError(AstrixError):
    def __init__(self, message: str = "Payment has not yet been verified for this booking."):
        super().__init__(code="PAYMENT_PENDING", message=message, status_code=status.HTTP_402_PAYMENT_REQUIRED)


class PaymentVerificationFailedError(AstrixError):
    def __init__(self, message: str = "Payment verification failed. Invalid signature or uncaptured payment."):
        super().__init__(code="PAYMENT_VERIFICATION_FAILED", message=message, status_code=status.HTTP_400_BAD_REQUEST)


class PaymentAmountMismatchError(AstrixError):
    def __init__(self, message: str = "Payment amount does not match expected booking fee."):
        super().__init__(code="PAYMENT_AMOUNT_MISMATCH", message=message, status_code=status.HTTP_400_BAD_REQUEST)


class ConnectorUnavailableError(AstrixError):
    def __init__(self, message: str = "External clinic integration is currently unavailable.", retryable: bool = True):
        super().__init__(code="CONNECTOR_UNAVAILABLE", message=message, status_code=status.HTTP_503_SERVICE_UNAVAILABLE, retryable=retryable)


class ExternalOutcomeUnknownError(AstrixError):
    def __init__(self, message: str = "External appointment write outcome is uncertain. Staff review initiated."):
        super().__init__(code="EXTERNAL_OUTCOME_UNKNOWN", message=message, status_code=status.HTTP_504_GATEWAY_TIMEOUT, retryable=False)


class RescheduleRequiresReviewError(AstrixError):
    def __init__(self, message: str = "Rescheduling cannot be completed automatically and requires clinic staff review."):
        super().__init__(code="RESCHEDULE_REQUIRES_REVIEW", message=message, status_code=status.HTTP_409_CONFLICT)


class RefundPendingError(AstrixError):
    def __init__(self, message: str = "Refund has been requested and is currently processing."):
        super().__init__(code="REFUND_PENDING", message=message, status_code=status.HTTP_202_ACCEPTED)


class AccessDeniedError(AstrixError):
    def __init__(self, message: str = "Access denied."):
        super().__init__(code="ACCESS_DENIED", message=message, status_code=status.HTTP_403_FORBIDDEN)


class IdempotencyConflictError(AstrixError):
    def __init__(self, message: str = "Idempotency key reused with different request payload."):
        super().__init__(code="IDEMPOTENCY_CONFLICT", message=message, status_code=status.HTTP_409_CONFLICT)


class NotFoundError(AstrixError):
    def __init__(self, message: str = "Requested resource was not found."):
        super().__init__(code="NOT_FOUND", message=message, status_code=status.HTTP_404_NOT_FOUND)


def format_error_response(code: str, message: str, retryable: bool = False, details: Optional[Dict[str, Any]] = None, request_id: str = "req_unknown"):
    return {
        "error": {
            "code": code,
            "message": message,
            "retryable": retryable,
            "details": details or {},
        },
        "request_id": request_id,
    }
