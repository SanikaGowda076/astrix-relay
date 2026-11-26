"""Patient Mobile OTP Verification Endpoints"""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.app.db.models.sessions import BookingSession
from backend.app.db.session import get_db
from backend.app.schemas.common import OtpSendRequest, OtpVerifyRequest
from backend.app.services.identity.otp_service import OtpService

router = APIRouter(prefix="/booking-sessions", tags=["Identity & OTP"])


@router.post("/{session_id}/otp/request")
def request_otp(session_id: str, req: OtpSendRequest, db: Session = Depends(get_db)):
    return OtpService.request_otp(db, session_id=session_id, mobile=req.mobile, patient_name=req.name)


@router.post("/{session_id}/otp/verify")
def verify_otp(session_id: str, req: OtpVerifyRequest, db: Session = Depends(get_db)):
    success = OtpService.verify_otp(db, session_id=session_id, code=req.code)
    session = db.query(BookingSession).filter(BookingSession.id == session_id).first()
    return {"verified": success, "session_state": session.state}
