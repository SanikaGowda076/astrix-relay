"""Security utilities: Argon2id hashing, JWT, Symmetric Encryption, and OTP HMAC"""
import base64
import hashlib
import hmac
import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional
import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError, VerificationError
from cryptography.fernet import Fernet
from backend.app.core.config import settings

# Argon2id password hasher with secure defaults
ph = PasswordHasher(
    time_cost=3,
    memory_cost=65536,  # 64 MB
    parallelism=4,
    hash_len=32,
    salt_len=16,
)


def hash_password(password: str) -> str:
    return ph.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        return ph.verify(hashed_password, plain_password)
    except (VerifyMismatchError, VerificationError):
        return False


def create_access_token(data: Dict[str, Any], expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES))
    to_encode.update({"exp": expire, "iat": datetime.now(timezone.utc)})
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm="HS256")


def decode_access_token(token: str) -> Dict[str, Any]:
    return jwt.decode(token, settings.SECRET_KEY, algorithms=["HS256"])


def generate_secure_otp(length: int = 6) -> str:
    """Generates a cryptographically secure numeric OTP."""
    digits = "0123456789"
    return "".join(secrets.choice(digits) for _ in range(length))


def hash_otp_code(otp_code: str, salt_secret: str) -> str:
    """Creates a secure HMAC-SHA256 hash of an OTP code to avoid storing plaintext in database."""
    key = (settings.SECRET_KEY + salt_secret).encode("utf-8")
    return hmac.new(key, otp_code.encode("utf-8"), hashlib.sha256).hexdigest()


def verify_otp_code(plain_otp: str, hashed_otp: str, salt_secret: str) -> bool:
    """Constant-time comparison of OTP hash."""
    expected_hash = hash_otp_code(plain_otp, salt_secret)
    return hmac.compare_digest(expected_hash, hashed_otp)


def get_fernet_cipher() -> Fernet:
    """Derives a stable 32-byte url-safe base64 key from CONNECTOR_ENCRYPTION_KEY."""
    raw_key = settings.CONNECTOR_ENCRYPTION_KEY.encode("utf-8")
    digest = hashlib.sha256(raw_key).digest()
    b64_key = base64.urlsafe_b64encode(digest)
    return Fernet(b64_key)


def encrypt_credential(plain_text: str) -> str:
    """Encrypts sensitive connector credentials at rest."""
    cipher = get_fernet_cipher()
    return cipher.encrypt(plain_text.encode("utf-8")).decode("utf-8")


def decrypt_credential(cipher_text: str) -> str:
    """Decrypts sensitive connector credentials at rest."""
    cipher = get_fernet_cipher()
    return cipher.decrypt(cipher_text.encode("utf-8")).decode("utf-8")
