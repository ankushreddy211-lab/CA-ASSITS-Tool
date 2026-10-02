from fastapi import APIRouter, Depends, UploadFile, File, Form, HTTPException, status
from app.deps import get_tenant_db, TenantIsolatedDatabase
from app.auth import get_current_user, UserIdentity, require_role, Role
from ingestion.pipeline import IngestionPipeline

router = APIRouter()

@router.post("/")
async def upload_audit_file(
    client_id: str = Form(...),
    financial_year: str = Form(...),
    file: UploadFile = File(...),
    db: TenantIsolatedDatabase = Depends(get_tenant_db),
    user: UserIdentity = Depends(require_role([Role.SYSTEM_ADMIN, Role.PARTNER, Role.MANAGER, Role.ARTICLE]))
):
    """
    V1 Enterprise Ingestion Endpoint.
    Accepts Tally XML and immediately offloads it to the IngestionPipeline.
    Protected by RBAC and Tenant Isolation.
    """
    if not file.filename.endswith(".xml"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Currently, only Tally XML (.xml) files are supported for MVP."
        )
        
    try:
        # Read the file into memory
        raw_bytes = await file.read()
        
        # Initialize the pipeline securely
        pipeline = IngestionPipeline(db=db)
        
        # Execute the import synchronously for the MVP Demo
        # (In prod, this should be sent to a Celery Worker / BackgroundTask)
        manifest_id = pipeline.execute_tally_import(
            client_id=client_id,
            financial_year=financial_year,
            user_id=user.user_id,
            raw_xml=raw_bytes
        )
        
        return {
            "status": "ACCEPTED",
            "message": "File ingested successfully.",
            "manifest_id": manifest_id,
            "firm_id": db.tenant_id
        }
        
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Ingestion failed: {str(e)}"
        )
