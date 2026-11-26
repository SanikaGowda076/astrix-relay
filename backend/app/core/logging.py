"""Structured JSON Logging with Redaction for Sensitive Information"""
import json
import logging
import re
import sys
from datetime import datetime, timezone
from typing import Any, Dict

SENSITIVE_KEYS = {
    "password", "secret", "token", "access_token", "refresh_token",
    "otp", "otp_code", "authorization", "key_secret", "signature",
    "client_secret", "encrypted_config", "card_number", "cvv"
}

PHONE_RE = re.compile(r"(\+?\d{1,3}[- ]?)?\(?\d{3}\)?[- ]?\d{3}[- ]?(\d{4})")


def redact_dict(data: Any) -> Any:
    """Recursively redacts sensitive keys and phone numbers."""
    if isinstance(data, dict):
        cleaned = {}
        for k, v in data.items():
            if str(k).lower() in SENSITIVE_KEYS:
                cleaned[k] = "[REDACTED]"
            else:
                cleaned[k] = redact_dict(v)
        return cleaned
    elif isinstance(data, list):
        return [redact_dict(item) for item in data]
    elif isinstance(data, str):
        # Partially redact phone numbers: show only last 4 digits
        if len(data) >= 10 and data.replace("+", "").replace("-", "").replace(" ", "").isdigit():
            return f"***-***-{data[-4:]}"
        return data
    return data


class JSONFormatter(logging.Formatter):
    """Formats log records as structured JSON."""
    def format(self, record: logging.LogRecord) -> str:
        log_obj: Dict[str, Any] = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        if hasattr(record, "request_id"):
            log_obj["request_id"] = record.request_id
        if hasattr(record, "correlation_id"):
            log_obj["correlation_id"] = record.correlation_id
        if hasattr(record, "tenant_id"):
            log_obj["tenant_id"] = str(record.tenant_id)
        if hasattr(record, "extra_data") and isinstance(record.extra_data, dict):
            log_obj["data"] = redact_dict(record.extra_data)
        if record.exc_info:
            log_obj["exception"] = self.formatException(record.exc_info)

        return json.dumps(log_obj)


def setup_logging():
    logger = logging.getLogger("astrix")
    logger.setLevel(logging.INFO)
    logger.handlers.clear()

    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(JSONFormatter())
    logger.addHandler(handler)
    return logger


logger = setup_logging()
