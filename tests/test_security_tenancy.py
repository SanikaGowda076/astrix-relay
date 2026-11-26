"""Security, Tenancy, and Production Readiness Tests"""
import pytest

from backend.app.core.config import Settings
from backend.app.core.errors import AccessDeniedError
from backend.app.core.security import create_access_token
from backend.app.core.tenancy import StaffPrincipal


def test_staff_role_enforcement():
    # Staff is receptionist in clinic_1 and has no role in clinic_2
    principal = StaffPrincipal(
        staff_id="00000000-0000-0000-0000-000000000001",
        email="receptionist@clinic.test",
        memberships={"clinic_1": "receptionist"},
    )
    # Allowed as receptionist
    assert principal.has_role("clinic_1", ["receptionist", "admin"]) is True

    # Denied for owner-only operations
    assert principal.has_role("clinic_1", ["owner"]) is False

    # Denied cross-tenant access to clinic_2
    assert principal.has_role("clinic_2", ["receptionist", "admin", "owner"]) is False


def test_production_readiness_validator():
    # 1. Unsafe secret key in production raises ValueError
    unsafe_settings = Settings(
        ENVIRONMENT="production",
        SECRET_KEY="change_in_production_short",
        DEMO_SHOW_OTP=False,
        ENABLE_DEMO_MODE=False,
        DATABASE_URL="postgresql://user:pass@localhost:5432/db",
    )
    with pytest.raises(ValueError) as exc1:
        unsafe_settings.validate_production_readiness()
    assert "Unsafe SECRET_KEY" in str(exc1.value)

    # 2. Demo show OTP in production raises ValueError
    demo_otp_settings = Settings(
        ENVIRONMENT="production",
        SECRET_KEY="a_very_secure_and_long_production_secret_key_32chars",
        DEMO_SHOW_OTP=True,
        ENABLE_DEMO_MODE=False,
        DATABASE_URL="postgresql://user:pass@localhost:5432/db",
    )
    with pytest.raises(ValueError) as exc2:
        demo_otp_settings.validate_production_readiness()
    assert "DEMO_SHOW_OTP must be FALSE in production" in str(exc2.value)

    # 3. SQLite in production raises ValueError
    sqlite_prod_settings = Settings(
        ENVIRONMENT="production",
        SECRET_KEY="a_very_secure_and_long_production_secret_key_32chars",
        DEMO_SHOW_OTP=False,
        ENABLE_DEMO_MODE=False,
        DATABASE_URL="sqlite:///./prod.db",
    )
    with pytest.raises(ValueError) as exc3:
        sqlite_prod_settings.validate_production_readiness()
    assert "PostgreSQL is required" in str(exc3.value)


def test_api_public_clinic_read_flow(client):
    res = client.get("/api/v1/public/clinics/test-dental")
    assert res.status_code == 200
    data = res.json()
    assert data["slug"] == "test-dental"
    assert data["name"] == "Test Dental Clinic"

    res_docs = client.get("/api/v1/public/clinics/test-dental/doctors")
    assert res_docs.status_code == 200
    assert len(res_docs.json()) >= 1
    assert res_docs.json()[0]["name"] == "Dr. Test Rao"
