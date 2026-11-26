"""Staff Authentication Endpoints"""
from datetime import datetime, timedelta, timezone
from typing import Dict
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.core.errors import AccessDeniedError, NotFoundError
from backend.app.core.security import create_access_token, hash_password, verify_password
from backend.app.core.tenancy import StaffPrincipal, get_current_staff
from backend.app.db.models.staff import ClinicStaffMembership, StaffSession, StaffUser
from backend.app.db.session import get_db

router = APIRouter(prefix="/auth", tags=["Staff Auth"])


class LoginRequest(BaseModel):
    email: str
    password: str


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in_seconds: int
    staff_id: str
    email: str
    memberships: Dict[str, str]


@router.post("/login", response_model=LoginResponse)
def login(req: LoginRequest, db: Session = Depends(get_db)):
    staff = db.query(StaffUser).filter(StaffUser.email == req.email, StaffUser.is_active == True).first()
    if not staff or not verify_password(req.password, staff.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")

    memberships = {str(m.clinic_id): m.role for m in staff.memberships if m.is_active}
    token_data = {
        "sub": str(staff.id),
        "email": staff.email,
        "type": "staff",
        "memberships": memberships,
    }
    expires_delta = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    token = create_access_token(token_data, expires_delta=expires_delta)

    return LoginResponse(
        access_token=token,
        expires_in_seconds=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        staff_id=str(staff.id),
        email=staff.email,
        memberships=memberships,
    )


@router.get("/me")
def get_me(staff: StaffPrincipal = Depends(get_current_staff)):
    return {
        "staff_id": str(staff.staff_id),
        "email": staff.email,
        "memberships": staff.memberships,
    }


@router.post("/logout")
def logout(staff: StaffPrincipal = Depends(get_current_staff)):
    return {"message": "Logged out successfully"}
