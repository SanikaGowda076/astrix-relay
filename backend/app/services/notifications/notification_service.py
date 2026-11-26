"""Transactional Outbox Notification Service"""
import json
from datetime import datetime, timezone
from typing import Any, Dict, Optional
from sqlalchemy.orm import Session
from backend.app.db.models.jobs import NotificationJob


class NotificationService:
    @staticmethod
    def queue_notification(
        db: Session,
        clinic_id: str,
        recipient: str,
        template_name: str,
        payload: Dict[str, Any],
        channel: str = "sms",
        idempotency_key: Optional[str] = None,
    ) -> NotificationJob:
        """Enqueues notification transactionally with idempotency protection."""
        key = idempotency_key or f"notif_{clinic_id}_{template_name}_{recipient}_{int(datetime.now(timezone.utc).timestamp())}"
        
        existing = db.query(NotificationJob).filter(NotificationJob.idempotency_key == key).first()
        if existing:
            return existing

        job = NotificationJob(
            clinic_id=clinic_id,
            recipient=recipient,
            channel=channel,
            template_name=template_name,
            payload=json.dumps(payload),
            status="QUEUED",
            idempotency_key=key,
        )
        db.add(job)
        db.flush()
        return job
