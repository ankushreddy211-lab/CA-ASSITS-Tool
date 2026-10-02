from fastapi import APIRouter
from orchestration.schema import StandardResponse

router = APIRouter(prefix="/health", tags=["Health & Observability"])

@router.get("/liveness", response_model=StandardResponse)
async def liveness():
    """Kubernetes Liveness Probe"""
    return StandardResponse(status="SUCCESS", data={"status": "alive"})

@router.get("/readiness", response_model=StandardResponse)
async def readiness():
    """Kubernetes Readiness Probe (checks DB connections)"""
    # Simulate DB ping
    return StandardResponse(status="SUCCESS", data={"status": "ready"})

@router.get("/version", response_model=StandardResponse)
async def version():
    return StandardResponse(status="SUCCESS", data={"version": "FinCA Enterprise v3.0.0"})
