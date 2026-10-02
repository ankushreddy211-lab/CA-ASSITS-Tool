import os
import uuid
import logging
import traceback
from typing import Optional
from pydantic import BaseModel
from fastapi import APIRouter, UploadFile, File, HTTPException, Depends, BackgroundTasks
from supabase import Client

from app.deps import get_supabase, get_current_user
from pipeline.workers.tally_worker import process_tally_xml

logger = logging.getLogger("assistca.tally_router")
router = APIRouter()

# ---------------------------
# Pydantic Schemas
# ---------------------------
class ImportStatusResponse(BaseModel):
    id: str
    report_id: str
    file_name: str
    status: str
    total_vouchers: Optional[int] = 0
    error_message: Optional[str] = None

class ProcessStorageRequest(BaseModel):
    report_id: str
    storage_path: str
    file_name: str
    client_id: Optional[str] = None


# ---------------------------
# Routes
# ---------------------------
@router.post("/process-storage")
async def process_storage_file(
    req: ProcessStorageRequest,
    background_tasks: BackgroundTasks,
    supabase: Client = Depends(get_supabase),
    current_user_id: str = Depends(get_current_user)
):
    """
    Phase 4: Client uploads directly to Supabase Storage. 
    Triggers Celery worker with storage path (or offloads to BackgroundTasks if Celery is offline).
    """
    if not req.file_name.lower().endswith('.xml'):
        raise HTTPException(status_code=400, detail="Only XML files are supported.")
    
    # Auto-create audit_report if it's the mock ID or doesn't exist
    if req.report_id == "00000000-0000-0000-0000-000000000000":
        req.report_id = str(uuid.uuid4())
        
    res = supabase.table("audit_reports").select("id").eq("id", req.report_id).execute()
    if not res.data:
        insert_data = {
            "id": req.report_id,
            "filename": req.file_name,
            "status": "queued",
            "user_id": getattr(current_user_id, "user_id", str(current_user_id))
        }
        if req.client_id:
            insert_data["client_id"] = req.client_id
            
        supabase.table("audit_reports").insert(insert_data).execute()
    
    # Generate a DETERMINISTIC import record in Supabase
    import_id = str(uuid.uuid5(uuid.NAMESPACE_OID, req.storage_path))
    
    try:
        supabase.table("tally_imports").insert({
            "id": import_id,
            "report_id": req.report_id,
            "file_name": req.file_name,
            "status": "pending"
        }).execute()
        
        # Dispatch Celery worker cleanly with background fallback
        try:
            process_tally_xml.delay(import_id, req.storage_path)
        except Exception as celery_err:
            logger.warning(f"Celery broker unavailable ({celery_err}). Offloading to FastAPI BackgroundTasks.")
            # 🚀 Non-blocking execution using process_tally_xml.run()
            background_tasks.add_task(process_tally_xml.run, import_id, req.storage_path)
        
    except Exception as e:
        error_str = str(e).lower()
        if "duplicate" in error_str or "23505" in error_str or "conflict" in error_str:
            return {"message": "Tally import already queued", "import_id": import_id, "report_id": req.report_id}
            
        logger.error(f"Database error during tally import queueing: {e}")
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Database error: {str(e)}")

    return {"message": "Tally import queued successfully", "import_id": import_id, "report_id": req.report_id}


@router.get("/{import_id}/status", response_model=ImportStatusResponse)
async def get_import_status(
    import_id: str,
    supabase: Client = Depends(get_supabase),
    current_user_id: str = Depends(get_current_user)
):
    try:
        response = supabase.table("tally_imports").select("*").eq("id", import_id).execute()
        if not response.data:
            raise HTTPException(status_code=404, detail="Import record not found.")
        
        row = response.data[0]
        
        # Safely extract total_vouchers from workflow_state json if present
        workflow_state = row.get("workflow_state") or {}
        total_vouchers = workflow_state.get("total_vouchers", 0) if isinstance(workflow_state, dict) else 0

        return ImportStatusResponse(
            id=row["id"],
            report_id=row["report_id"],
            file_name=row.get("file_name", ""),
            status=row.get("status", "pending"),
            total_vouchers=total_vouchers,
            error_message=row.get("error_message")
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error fetching import status for {import_id}: {e}")
        raise HTTPException(status_code=500, detail=f"Database error: {str(e)}")