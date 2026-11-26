"""Payment Adapter Contract and Razorpay Implementation"""
from abc import ABC, abstractmethod
import hashlib
import hmac
from typing import Any, Dict, Optional
import httpx

from backend.app.core.config import settings
from backend.app.core.errors import PaymentVerificationFailedError


class BasePaymentAdapter(ABC):
    @abstractmethod
    def create_order(self, amount_minor: int, currency: str, receipt: str, notes: Optional[Dict[str, str]] = None) -> Dict[str, Any]:
        pass

    @abstractmethod
    def verify_payment_signature(self, order_id: str, payment_id: str, signature: str) -> bool:
        pass

    @abstractmethod
    def verify_webhook_signature(self, raw_body: bytes, signature_header: str) -> bool:
        pass

    @abstractmethod
    def refund_payment(self, payment_id: str, amount_minor: int, reason: Optional[str] = None) -> Dict[str, Any]:
        pass


class RazorpayAdapter(BasePaymentAdapter):
    """Official Razorpay Sandbox API integration."""

    def __init__(
        self,
        key_id: Optional[str] = None,
        key_secret: Optional[str] = None,
        webhook_secret: Optional[str] = None,
    ):
        self.key_id = key_id or settings.RAZORPAY_KEY_ID
        self.key_secret = key_secret or settings.RAZORPAY_KEY_SECRET
        self.webhook_secret = webhook_secret or settings.RAZORPAY_WEBHOOK_SECRET
        self.base_url = "https://api.razorpay.com/v1"

    def create_order(self, amount_minor: int, currency: str, receipt: str, notes: Optional[Dict[str, str]] = None) -> Dict[str, Any]:
        # If in test/demo mode or keys are mock keys, generate structured order
        if self.key_id.startswith("rzp_test_astrixdemo"):
            order_id = f"order_{hashlib.md5(receipt.encode()).hexdigest()[:14]}"
            return {
                "id": order_id,
                "entity": "order",
                "amount": amount_minor,
                "amount_paid": 0,
                "amount_due": amount_minor,
                "currency": currency,
                "receipt": receipt,
                "status": "created",
                "notes": notes or {},
            }

        try:
            with httpx.Client(auth=(self.key_id, self.key_secret), timeout=5.0) as client:
                res = client.post(
                    f"{self.base_url}/orders",
                    json={
                        "amount": amount_minor,
                        "currency": currency,
                        "receipt": receipt,
                        "notes": notes or {},
                    },
                )
                if res.status_code not in (200, 201):
                    raise PaymentVerificationFailedError(f"Razorpay order creation failed: {res.text}")
                return res.json()
        except httpx.RequestError as exc:
            raise PaymentVerificationFailedError(f"Payment gateway connection error: {exc}")

    def verify_payment_signature(self, order_id: str, payment_id: str, signature: str) -> bool:
        """Verifies HMAC-SHA256 signature calculated over order_id|payment_id."""
        msg = f"{order_id}|{payment_id}".encode("utf-8")
        expected_signature = hmac.new(self.key_secret.encode("utf-8"), msg, hashlib.sha256).hexdigest()
        return hmac.compare_digest(expected_signature, signature)

    def verify_webhook_signature(self, raw_body: bytes, signature_header: str) -> bool:
        """Verifies webhook signature using HMAC-SHA256 against raw request payload."""
        expected_signature = hmac.new(self.webhook_secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
        return hmac.compare_digest(expected_signature, signature_header)

    def refund_payment(self, payment_id: str, amount_minor: int, reason: Optional[str] = None) -> Dict[str, Any]:
        if self.key_id.startswith("rzp_test_astrixdemo"):
            return {
                "id": f"rfnd_{hashlib.md5(payment_id.encode()).hexdigest()[:14]}",
                "entity": "refund",
                "amount": amount_minor,
                "currency": "INR",
                "payment_id": payment_id,
                "status": "processed",
            }

        try:
            with httpx.Client(auth=(self.key_id, self.key_secret), timeout=6.0) as client:
                res = client.post(
                    f"{self.base_url}/payments/{payment_id}/refund",
                    json={"amount": amount_minor, "notes": {"reason": reason or "Patient cancellation"}},
                )
                if res.status_code not in (200, 201):
                    raise PaymentVerificationFailedError(f"Refund initiation failed: {res.text}")
                return res.json()
        except httpx.RequestError as exc:
            raise PaymentVerificationFailedError(f"Payment gateway refund connection error: {exc}")
