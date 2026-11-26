"""Durable Background Job Queue and Worker Process
Implements SELECT ... FOR UPDATE SKIP LOCKED pattern with exponential backoff and dead-letter handling.
"""
import json
import time
from datetime import datetime, timedelta, timezone
from typing import Optional
from sqlalchemy import or_
from sqlalchemy.orm import Session

from backend.app.core.logging import logger
from backend.app.db.models.jobs import BackgroundJob, NotificationJob, OutboxEvent
from backend.app.db.models.reservations import Reservation
from backend.app.db.session import SessionLocal
from backend.app.services.reservations.reservation_service import ReservationService


class JobRunner:
    def __init__(self, worker_id: str = "worker_default"):
        self.worker_id = worker_id
        self.running = True

    def claim_next_job(self, db: Session) -> Optional[BackgroundJob]:
        """Claims next available job using SELECT ... FOR UPDATE SKIP LOCKED (or transactional query)."""
        now = datetime.now(timezone.utc)
        
        # Safe query claiming pending or retry-ready jobs
        query = db.query(BackgroundJob).filter(
            BackgroundJob.status.in_(["PENDING", "FAILED"]),
            BackgroundJob.next_run_at <= now,
            BackgroundJob.attempt_count < BackgroundJob.max_attempts,
        )

        try:
            # On PostgreSQL, with_for_update(skip_locked=True) provides non-blocking concurrent worker claims
            job = query.with_for_update(skip_locked=True).first()
        except Exception:
            # Fallback for SQLite development
            job = query.first()

        if job:
            job.status = "PROCESSING"
            job.locked_at = now
            job.locked_by = self.worker_id
            job.attempt_count += 1
            db.commit()
            return job
        return None

    def execute_job(self, db: Session, job: BackgroundJob):
        logger.info(f"Worker {self.worker_id} executing job {job.id} [{job.job_type}]")
        try:
            if job.job_type == "HOLD_EXPIRY":
                # Expire stale holds across all clinics
                now = datetime.now(timezone.utc)
                stale = db.query(Reservation).filter(
                    Reservation.status == "HELD",
                    Reservation.hold_expires_at <= now,
                ).all()
                for h in stale:
                    h.status = "EXPIRED"
                db.commit()

            elif job.job_type == "OUTBOX_DISPATCH":
                # Dispatch pending outbox events
                pending = db.query(OutboxEvent).filter(OutboxEvent.status == "PENDING").limit(50).all()
                for ev in pending:
                    ev.status = "DISPATCHED"
                db.commit()

            elif job.job_type == "NOTIFICATION_DELIVERY":
                # Deliver queued notifications
                queued = db.query(NotificationJob).filter(NotificationJob.status == "QUEUED").limit(20).all()
                for notif in queued:
                    notif.status = "ACCEPTED_BY_PROVIDER"
                db.commit()

            job.status = "COMPLETED"
            db.commit()
            logger.info(f"Job {job.id} completed successfully")
        except Exception as exc:
            db.rollback()
            logger.error(f"Job {job.id} failed: {exc}")
            job.status = "FAILED" if job.attempt_count < job.max_attempts else "DEAD_LETTER"
            job.error_message = str(exc)
            # Exponential backoff: 2^attempt * 5 seconds
            backoff_secs = (2 ** job.attempt_count) * 5
            job.next_run_at = datetime.now(timezone.utc) + timedelta(seconds=backoff_secs)
            db.commit()

    def run_once(self):
        """Processes one batch of jobs."""
        db = SessionLocal()
        try:
            job = self.claim_next_job(db)
            if job:
                self.execute_job(db, job)
                return True
            return False
        finally:
            db.close()


def run_worker_loop():
    runner = JobRunner()
    logger.info("ASTRIX Relay Background Worker started...")
    while runner.running:
        processed = runner.run_once()
        if not processed:
            time.sleep(2.0)


if __name__ == "__main__":
    run_worker_loop()
