import os
import uuid
import logging
import pdfplumber
import aiofiles
from fastapi import APIRouter, UploadFile, File, Form, HTTPException, Depends
from typing import List
from supabase import Client

from app.deps import get_supabase, get_current_user

router = APIRouter(prefix="/evidence", tags=["Evidence"])
logger = logging.getLogger("assistca.evidence")

@router.post("/upload")
async def upload_evidence(
    files: List[UploadFile] = File(...),
    violation_id: str = Form(None),
    match_id: str = Form(None),
    document_type: str = Form("INVOICE"),
    supabase: Client = Depends(get_supabase),
    current_user_id: str = Depends(get_current_user)
):
    """
    Uploads physical documents to the Secure Audit Vault (Supabase Storage),
    extracts OCR text via pdfplumber (if PDF), and links to a violation or match.
    """
    if not violation_id and not match_id:
        raise HTTPException(status_code=400, detail="Must provide either a violation_id or match_id to bind evidence.")

    import asyncio

    uploaded_records = []
    
    try:
        for file in files:
            import hashlib
            
            # Stream the file to disk to prevent OOM on large files
            temp_path = f"tmp_{uuid.uuid4()}_{file.filename}"
            file_hash_obj = hashlib.sha256()
            
            try:
                with open(temp_path, "wb") as f:
                    while chunk := await file.read(8192):
                        f.write(chunk)
                        file_hash_obj.update(chunk)
                
                file_hash = file_hash_obj.hexdigest()
                
                # 1. OCR Extraction (if PDF)
                def extract_pdf_text(filepath, filename):
                    extracted = ""
                    if filename.lower().endswith('.pdf'):
                        try:
                            with pdfplumber.open(filepath) as pdf:
                                for page in pdf.pages:
                                    extracted += (page.extract_text() or "") + "\n"
                        except Exception as e:
                            logger.warning(f"Failed to extract text from PDF: {e}")
                    return extracted
                    
                extracted_text = await asyncio.to_thread(extract_pdf_text, temp_path, file.filename)

                # 2. Upload to Supabase Storage bucket 'audit_vault'
                file_ext = file.filename.split(".")[-1]
                unique_filename = f"{uuid.uuid4()}.{file_ext}"
                storage_path = f"evidence/{unique_filename}"
                
                def upload_to_supabase(path, filepath, content_type):
                    with open(filepath, "rb") as f:
                        supabase.storage.from_("audit_vault").upload(
                            path=path,
                            file=f,
                            file_options={"content-type": content_type}
                        )
                    return supabase.storage.from_("audit_vault").get_public_url(path)
                    
                evidence_url = await asyncio.to_thread(upload_to_supabase, storage_path, temp_path, file.content_type)
            
            finally:
                if os.path.exists(temp_path):
                    os.remove(temp_path)

            # 3. Insert metadata into audit_evidence
            db_payload = {
                "document_url": evidence_url,
                "document_type": document_type,
                "uploaded_by": current_user_id,
                "extracted_text": extracted_text[:10000], # Limit size if needed
                "file_hash": file_hash
            }
            
            if violation_id:
                db_payload["violation_id"] = violation_id
            if match_id:
                db_payload["match_id"] = match_id

            def insert_db(payload):
                return supabase.table("audit_evidence").insert(payload).execute()
                
            db_res = await asyncio.to_thread(insert_db, db_payload)
            
            if db_res.data:
                uploaded_records.append({
                    "evidence_url": evidence_url,
                    "evidence_id": db_res.data[0]["id"]
                })

        return {
            "status": "success",
            "message": f"{len(uploaded_records)} evidence files successfully bound.",
            "records": uploaded_records
        }

    except Exception as e:
        logger.error(f"Vault Upload Error: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to secure evidence in vault: {str(e)}")

@router.get("/{violation_id}")
async def get_evidence(violation_id: str, supabase: Client = Depends(get_supabase), current_user_id: str = Depends(get_current_user)):
    """
    Fetches evidence URLs bound to a specific violation.
    """
    try:
        # First verify the user owns the report this violation belongs to
        violation_res = supabase.table("audit_violations").select("report_id").eq("id", violation_id).execute()
        if not violation_res.data:
             raise HTTPException(status_code=404, detail="Violation not found.")
             
        report_id = violation_res.data[0]["report_id"]
        from app.main import verify_report_ownership
        verify_report_ownership(report_id, current_user_id, supabase)

        res = supabase.table("audit_evidence").select("*").eq("violation_id", violation_id).execute()
        return {"data": res.data}
    except HTTPException as he:
        raise he
    except Exception as e:
        logger.error(f"Failed to retrieve evidence: {e}")
        raise HTTPException(status_code=500, detail="Vault retrieval failed.")
