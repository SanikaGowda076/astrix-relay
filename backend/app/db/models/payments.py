"""Payment, Payment Order, and Refund Models"""
import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import relationship
from backend.app.db.session import Base


def generate_uuid():
    return str(uuid.uuid4())


class Payment(Base):
    """Payment record tracking lifecycle separately from appointment status."""
    __tablename__ = "payments"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    clinic_id = Column(String(36), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False, index=True)
    public_id = Column(String(64), unique=True, index=True, nullable=False, default=lambda: f"pay_{uuid.uuid4().hex[:12]}")
    session_id = Column(String(36), ForeignKey("booking_sessions.id", ondelete="CASCADE"), nullable=True, index=True)
    appointment_id = Column(String(36), ForeignKey("appointments.id", ondelete="SET NULL"), nullable=True, index=True)
    
    provider = Column(String(32), nullable=False, default="razorpay")  # razorpay, dev
    provider_order_id = Column(String(128), nullable=False, index=True)
    provider_payment_id = Column(String(128), nullable=True, index=True)
    amount_minor = Column(Integer, nullable=False)
    currency = Column(String(3), nullable=False, default="INR")
    
    # States: CREATED, PENDING, AUTHORISED, CAPTURED, FAILED, UNKNOWN
    status = Column(String(32), nullable=False, default="CREATED", index=True)
    signature = Column(String(255), nullable=True)
    idempotency_key = Column(String(128), nullable=True, index=True)
    failure_reason = Column(Text, nullable=True)

    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)

    appointment = relationship("Appointment", back_populates="payments")
    refunds = relationship("Refund", back_populates="payment", cascade="all, delete-orphan")


class PaymentOrder(Base):
    """Server-side created payment order mapping."""
    __tablename__ = "payment_orders"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    clinic_id = Column(String(36), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False, index=True)
    session_id = Column(String(36), ForeignKey("booking_sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    provider = Column(String(32), nullable=False, default="razorpay")
    provider_order_id = Column(String(128), unique=True, nullable=False, index=True)
    amount_minor = Column(Integer, nullable=False)
    currency = Column(String(3), nullable=False, default="INR")
    status = Column(String(32), nullable=False, default="CREATED")  # CREATED, PAID, EXPIRED
    expires_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)


class Refund(Base):
    """Refund lifecycle tracking."""
    __tablename__ = "refunds"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    clinic_id = Column(String(36), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False, index=True)
    payment_id = Column(String(36), ForeignKey("payments.id", ondelete="CASCADE"), nullable=False, index=True)
    appointment_id = Column(String(36), ForeignKey("appointments.id", ondelete="SET NULL"), nullable=True, index=True)
    provider_refund_id = Column(String(128), nullable=True, index=True)
    amount_minor = Column(Integer, nullable=False)
    currency = Column(String(3), nullable=False, default="INR")
    reason = Column(Text, nullable=True)
    
    # States: REQUESTED, SUBMITTED, PENDING, COMPLETED, FAILED
    status = Column(String(32), nullable=False, default="REQUESTED", index=True)
    idempotency_key = Column(String(128), nullable=True, index=True)
    failure_reason = Column(Text, nullable=True)

    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)

    payment = relationship("Payment", back_populates="refunds")
