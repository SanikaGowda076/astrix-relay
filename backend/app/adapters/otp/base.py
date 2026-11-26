"""OTP Adapter Interface and Implementations"""
from abc import ABC, abstractmethod
from typing import Optional
from backend.app.core.config import settings
from backend.app.core.logging import logger


class BaseOtpAdapter(ABC):
    @abstractmethod
    def send_otp(self, destination_mobile: str, otp_code: str) -> bool:
        pass


class DevOtpAdapter(BaseOtpAdapter):
    """Development OTP provider that logs securely without exposing plaintext in production."""

    def __init__(self, demo_mode: bool = True):
        self.demo_mode = demo_mode

    def send_otp(self, destination_mobile: str, otp_code: str) -> bool:
        if settings.DEMO_SHOW_OTP and settings.ENABLE_DEMO_MODE:
            logger.info(f"[DEV OTP] Code generated for {destination_mobile[-4:]}: {otp_code}")
        else:
            logger.info(f"[DEV OTP] Dispatched challenge to {destination_mobile[-4:]}")
        return True


class RealOtpAdapter(BaseOtpAdapter):
    """Real SMS/WhatsApp OTP provider (e.g., Twilio / Karix / Gupshup)."""

    def __init__(self, api_key: Optional[str] = None, sender_id: Optional[str] = None):
        self.api_key = api_key
        self.sender_id = sender_id or "ASTRIX"

    def send_otp(self, destination_mobile: str, otp_code: str) -> bool:
        if not self.api_key:
            # Without credentials, safely fall back to development logger in non-production
            if settings.ENVIRONMENT != "production":
                return DevOtpAdapter().send_otp(destination_mobile, otp_code)
            raise ValueError("Production SMS provider API key is not configured.")
        # In real production, would call HTTP provider endpoint here
        return True
