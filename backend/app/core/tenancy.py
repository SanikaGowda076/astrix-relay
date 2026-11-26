"""Multi-tenancy context and role-based authorisation helpers"""
from typing import Optional, List
from uuid import UUID
from fastapi import Depends, Header, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
import jwt

from backend.app.core.config import settings
from backend.app.core.errors import AccessDeniedError
from backend.app.core.security import decode_access_token

security_bearer = HTTPBearer(auto_error=False)


class TenantContext:
    """Holds active clinic context for current request."""
    def __init__(self, clinic_id: UUID, clinic_slug: str):
        self.clinic_id = clinic_id
        self.clinic_slug = clinic_slug


class StaffPrincipal:
    """Represents an authenticated staff member and their memberships."""
    def __init__(self, staff_id: UUID, email: str, memberships: dict):
        self.staff_id = staff_id
        self.email = email
        # memberships: {str(clinic_id): role}
        self.memberships = memberships

    def has_role(self, clinic_id: UUID, allowed_roles: List[str]) -> bool:
        clinic_key = str(clinic_id)
        role = self.memberships.get(clinic_key)
        if not role:
            return False
        return role in allowed_roles


def get_current_staff(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security_bearer),
) -> StaffPrincipal:
    if not credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"error": {"code": "AUTH_REQUIRED", "message": "Bearer token required", "retryable": False}},
            headers={"WWW-Authenticate": "Bearer"},
        )
    token = credentials.credentials
    try:
        payload = decode_access_token(token)
        if payload.get("type") != "staff":
            raise AccessDeniedError("Invalid token type for staff endpoint")
        staff_id = UUID(payload["sub"])
        email = payload["email"]
        memberships = payload.get("memberships", {})
        return StaffPrincipal(staff_id=staff_id, email=email, memberships=memberships)
    except (jwt.PyJWTError, KeyError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"error": {"code": "INVALID_TOKEN", "message": "Invalid or expired access token", "retryable": False}},
            headers={"WWW-Authenticate": "Bearer"},
        )


def require_clinic_staff(
    clinic_id: UUID,
    allowed_roles: List[str] = ["owner", "admin", "receptionist"],
    staff: StaffPrincipal = Depends(get_current_staff),
) -> StaffPrincipal:
    if not staff.has_role(clinic_id, allowed_roles):
        raise AccessDeniedError("Staff user does not have required permissions for this clinic")
    return staff
