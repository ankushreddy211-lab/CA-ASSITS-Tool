import os
import re
import logging
from datetime import datetime, timedelta
import pandas as pd
from fastapi import APIRouter, HTTPException, Depends, UploadFile, File
from supabase import Client

from app.deps import get_supabase

router = APIRouter(prefix="/reconciliation", tags=["Three-Way Matching"])
logger = logging.getLogger("assistca.reconciliation")

from app.gst_reconciliation import run_gst_reconciliation

@router.post("/gst/upload")
async def upload_gstr3b(report_id: str, file: UploadFile = File(...), supabase: Client = Depends(get_supabase)):
    try:
        if not file.filename.endswith(".json"):
            raise HTTPException(status_code=400, detail="Only JSON GSTR-3B files are supported.")
            
        file_bytes = await file.read()
        result = run_gst_reconciliation(report_id, file_bytes, supabase)
        return result
    except Exception as e:
        logger.error(f"Failed to process GSTR-3B: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

