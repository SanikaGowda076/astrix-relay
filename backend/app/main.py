"""ASTRIX Relay Main FastAPI Application"""
import time
import uuid
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from backend.app.api.v1 import (
    appointments,
    auth,
    availability,
    booking_sessions,
    otp,
    payments,
    public_clinics,
)
from backend.app.api.v1.admin import dashboard
from backend.app.api.v1.demo import simulator
from backend.app.core.config import settings
from backend.app.core.errors import AstrixError, format_error_response
from backend.app.core.logging import logger
from backend.app.db.base import Base
from backend.app.db.session import engine


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup validation
    settings.validate_production_readiness()
    logger.info(f"Starting {settings.PROJECT_NAME} in [{settings.ENVIRONMENT}] environment.")
    # Auto-create tables for local/dev runs
    Base.metadata.create_all(bind=engine)
    yield
    logger.info(f"Shutting down {settings.PROJECT_NAME}.")


app = FastAPI(
    title=settings.PROJECT_NAME,
    description="Multi-tenant backend for embeddable AI-powered appointment booking agent.",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
)

# CORS Allowlist
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_request_id_and_logging(request: Request, call_next):
    req_id = request.headers.get("X-Request-ID") or f"req_{uuid.uuid4().hex[:12]}"
    request.state.request_id = req_id
    start_time = time.time()
    
    response = await call_next(request)
    
    duration_ms = (time.time() - start_time) * 1000
    response.headers["X-Request-ID"] = req_id
    response.headers["X-Response-Time-Ms"] = f"{duration_ms:.2f}"
    return response


# Global Exception Handlers
@app.exception_handler(AstrixError)
async def astrix_error_handler(request: Request, exc: AstrixError):
    req_id = getattr(request.state, "request_id", "req_unknown")
    logger.warning(f"Domain error [{exc.code}]: {exc.message} (req_id: {req_id})")
    return JSONResponse(
        status_code=exc.status_code,
        content=format_error_response(
            code=exc.code,
            message=exc.message,
            retryable=exc.retryable,
            details=exc.details,
            request_id=req_id,
        ),
    )


@app.exception_handler(Exception)
async def global_unhandled_exception_handler(request: Request, exc: Exception):
    req_id = getattr(request.state, "request_id", "req_unknown")
    logger.error(f"Unhandled exception on {request.method} {request.url.path}: {exc}", exc_info=True)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content=format_error_response(
            code="INTERNAL_SERVER_ERROR",
            message="An unexpected internal server error occurred.",
            retryable=True,
            request_id=req_id,
        ),
    )


# Health checks
@app.get(f"{settings.API_V1_PREFIX}/health/live", tags=["Health"])
def health_live():
    return {"status": "alive", "service": "ASTRIX Relay API"}


@app.get(f"{settings.API_V1_PREFIX}/health/ready", tags=["Health"])
def health_ready():
    # Verify DB connectivity
    try:
        with engine.connect() as conn:
            pass
        return {"status": "ready", "database": "connected"}
    except Exception as exc:
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={"status": "not_ready", "database": "disconnected", "error": str(exc)},
        )


# Include API Routers
app.include_router(public_clinics.router, prefix=settings.API_V1_PREFIX)
app.include_router(booking_sessions.router, prefix=settings.API_V1_PREFIX)
app.include_router(availability.router, prefix=settings.API_V1_PREFIX)
app.include_router(otp.router, prefix=settings.API_V1_PREFIX)
app.include_router(payments.router, prefix=settings.API_V1_PREFIX)
app.include_router(appointments.router, prefix=settings.API_V1_PREFIX)
app.include_router(auth.router, prefix=settings.API_V1_PREFIX)
app.include_router(dashboard.router, prefix=settings.API_V1_PREFIX)
app.include_router(simulator.router, prefix=settings.API_V1_PREFIX)
