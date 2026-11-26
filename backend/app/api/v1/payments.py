"""Payment Orders, Checkout Verification, and Razorpay Webhook Endpoints"""
from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from sqlalchemy.orm import Session

from backend.app.adapters.clinics.mock_clinic_adapter import MockClinicAdapter
from backend.app.adapters.payments.base import RazorpayAdapter
from backend.app.core.config import settings
from backend.app.db.models.payments import Payment
from backend.app.db.models.sessions import BookingSession
from backend.app.db.session import get_db
from backend.app.schemas.common import CheckoutVerificationRequest
from backend.app.services.payments.payment_service import PaymentService

router = APIRouter(tags=["Payments"])


@router.post("/booking-sessions/{session_id}/payment-orders")
def create_payment_order(session_id: str, db: Session = Depends(get_db)):
    return PaymentService.create_payment_order(db, session_id=session_id)


@router.get("/booking-sessions/{session_id}/payment-status")
def get_payment_status(session_id: str, db: Session = Depends(get_db)):
    session = db.query(BookingSession).filter(BookingSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking session not found")

    if not session.current_payment_id:
        return {"status": "NO_PAYMENT_INITIATED", "session_state": session.state}

    payment = db.query(Payment).filter(Payment.id == session.current_payment_id).first()
    return {
        "payment_id": payment.public_id,
        "status": payment.status,
        "amount_minor": payment.amount_minor,
        "currency": payment.currency,
        "session_state": session.state,
    }


@router.post("/payments/checkout-verification")
def verify_checkout(req: CheckoutVerificationRequest, db: Session = Depends(get_db)):
    clinic_adapter = MockClinicAdapter(base_url=settings.MOCK_CLINIC_BASE_URL)
    appointment = PaymentService.verify_and_confirm(
        db=db,
        session_id=req.session_id,
        razorpay_order_id=req.razorpay_order_id,
        razorpay_payment_id=req.razorpay_payment_id,
        razorpay_signature=req.razorpay_signature,
        clinic_adapter=clinic_adapter,
    )
    return {
        "status": "confirmed",
        "appointment_public_id": appointment.public_id,
        "start_time": appointment.start_time.isoformat(),
        "end_time": appointment.end_time.isoformat(),
        "external_booking_id": appointment.external_calendar_id,
    }


@router.post("/webhooks/payments/razorpay")
async def handle_razorpay_webhook(
    request: Request,
    x_razorpay_signature: str = Header(..., alias="X-Razorpay-Signature"),
    db: Session = Depends(get_db),
):
    raw_body = await request.body()
    clinic_adapter = MockClinicAdapter(base_url=settings.MOCK_CLINIC_BASE_URL)
    return PaymentService.process_razorpay_webhook(
        db=db,
        raw_body=raw_body,
        signature_header=x_razorpay_signature,
        clinic_adapter=clinic_adapter,
    )
