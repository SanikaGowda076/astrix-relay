"""ASTRIX Relay Configuration Settings"""
import os
from typing import List, Optional
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )

    PROJECT_NAME: str = "ASTRIX Relay"
    PROJECT_TAGLINE: str = "Your appointment, protected from first message to final confirmation."
    ENVIRONMENT: str = Field(default="development")  # development, test, demo, production
    DEBUG: bool = Field(default=False)

    # API
    API_V1_PREFIX: str = "/api/v1"
    SECRET_KEY: str = Field(default="astrix_relay_insecure_development_secret_change_in_production_32b")
    CONNECTOR_ENCRYPTION_KEY: str = Field(default="K1y5e0R_8u0N4nQzC6z7bW3c8rX9u2vA4s7t1w==")  # Base64 32 bytes or Fernet key
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    REFRESH_TOKEN_EXPIRE_DAYS: int = 14
    OTP_EXPIRE_MINUTES: int = 5
    OTP_MAX_ATTEMPTS: int = 3
    OTP_COOLDOWN_SECONDS: int = 60

    # Database
    DATABASE_URL: str = Field(
        default="sqlite:///./astrix_relay.db"
    )
    DATABASE_ECHO: bool = False

    # Demo mode controls
    ENABLE_DEMO_MODE: bool = Field(default=True)
    DEMO_SHOW_OTP: bool = Field(default=True)

    # CORS
    CORS_ORIGINS: List[str] = ["http://localhost:3000", "http://localhost:5173", "http://127.0.0.1:3000"]

    # External Integrations
    RAZORPAY_KEY_ID: str = Field(default="rzp_test_astrixdemo")
    RAZORPAY_KEY_SECRET: str = Field(default="astrix_test_secret_123456789")
    RAZORPAY_WEBHOOK_SECRET: str = Field(default="webhook_secret_astrix_2026")

    GOOGLE_CLIENT_ID: Optional[str] = None
    GOOGLE_CLIENT_SECRET: Optional[str] = None
    GOOGLE_REDIRECT_URI: str = "http://localhost:8000/api/v1/admin/connectors/google/callback"

    MOCK_CLINIC_BASE_URL: str = "http://127.0.0.1:8001"
    MOCK_CLINIC_API_KEY: str = "mock_clinic_secret_key_astrix_2026"

    # Default appointment duration and hold expiry
    DEFAULT_HOLD_DURATION_MINUTES: int = 15

    def validate_production_readiness(self):
        """Refuses unsafe configurations in production mode."""
        if self.ENVIRONMENT.lower() == "production":
            if "change_in_production" in self.SECRET_KEY or len(self.SECRET_KEY) < 32:
                raise ValueError("Unsafe SECRET_KEY configured in production.")
            if self.DEMO_SHOW_OTP:
                raise ValueError("DEMO_SHOW_OTP must be FALSE in production.")
            if self.ENABLE_DEMO_MODE:
                raise ValueError("ENABLE_DEMO_MODE must be FALSE in production.")
            if self.DATABASE_URL.startswith("sqlite"):
                raise ValueError("SQLite cannot be used in production; PostgreSQL is required.")


settings = Settings()
