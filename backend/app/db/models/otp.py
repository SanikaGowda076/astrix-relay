"""OTP Challenge Model"""
import uuid
from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String
from backend.app.db.session import Base


def generate_uuid():
    return str(uuid.uuid4())


class OtpChallenge(Base):
    """Cryptographically protected OTP challenge. No plaintext OTP is stored."""
    __tablename__ = "otp_challenges"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    clinic_id = Column(String(36), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False, index=True)
    session_id = Column(String(36), ForeignKey("booking_sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    destination_mobile = Column(String(32), nullable=False, index=True)
    otp_code_hash = Column(String(128), nullable=False)
    salt_secret = Column(String(64), nullable=False)
    
    expires_at = Column(DateTime(timezone=True), nullable=False, index=True)
    attempts_count = Column(Integer, default=0, nullable=False)
    max_attempts = Column(Integer, default=3, nullable=False)
    is_verified = Column(Boolean, default=False, nullable=False)
    verified_at = Column(DateTime(timezone=True), nullable=True)
    resend_available_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
