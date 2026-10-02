import os
import uuid
import logging
import aiofiles
from fastapi import APIRouter, UploadFile, File, HTTPException, Depends
from supabase import Client
from pydantic import BaseModel

from app.deps import get_supabase
from pipeline.workers.bank_worker import process_bank_statement

router = APIRouter(prefix="/bank", tags=["Bank Statements"])
logger = logging.getLogger("assistca.bank_api")

class ProcessBankStorageRequest(BaseModel):
    report_id: str
    storage_path: str
    file_name: str

@router.post("/process-storage")
async def process_storage_file(
    req: ProcessBankStorageRequest,
    supabase: Client = Depends(get_supabase)
):
    """
    Phase 4: Client uploads directly to Supabase Storage.
    Triggers Bank Extraction worker.
    """
    allowed_exts = ['.pdf', '.csv', '.xlsx', '.xls', '.png', '.jpg', '.jpeg']
    if not any(req.file_name.lower().endswith(ext) for ext in allowed_exts):
        raise HTTPException(status_code=400, detail="Only PDF, CSV, Excel, or Image bank statements are supported.")

    statement_id = str(uuid.uuid5(uuid.NAMESPACE_OID, req.storage_path))
    try:
        supabase.table("bank_statements").insert({
            "id": statement_id,
            "report_id": req.report_id,
            "file_name": req.file_name,
            "status": "PENDING"
        }).execute()
        
        # Queue Celery Task only if insert succeeds
        try:
            process_bank_statement.delay(statement_id, req.report_id, req.storage_path)
        except Exception as celery_err:
            logger.warning(f"Celery unavailable ({celery_err}). Running synchronously for E2E testing.")
            process_bank_statement(statement_id, req.report_id, req.storage_path)
        
    except Exception as e:
        error_str = str(e).lower()
        if "duplicate" in error_str or "23505" in error_str or "conflict" in error_str:
            return {"message": "Bank statement already queued", "statement_id": statement_id}
        raise HTTPException(status_code=500, detail=f"Database error: {str(e)}")

    return {"message": "Bank statement queued for processing", "statement_id": statement_id, "status": "PROCESSING"}

# ==========================================
# PHASE 11: BVRE API STANDARDIZATION
# ==========================================

@router.get("/status/{report_id}")
async def get_bank_status(report_id: str, supabase: Client = Depends(get_supabase)):
    res = supabase.table("bank_statements").select("*").eq("report_id", report_id).execute()
    return {"status": "success", "data": res.data}

@router.get("/metrics/{report_id}")
async def get_bank_metrics(report_id: str, supabase: Client = Depends(get_supabase)):
    res = supabase.table("bank_metrics_snapshots").select("*").eq("report_id", report_id).order("created_at", desc=True).limit(1).execute()
    return {"status": "success", "data": res.data[0] if res.data else None}

@router.get("/reconciliation/{report_id}")
async def get_bank_reconciliation(report_id: str, supabase: Client = Depends(get_supabase)):
    # Phase 10: Read from bank_matches and join to return flattened structure for frontend
    statements = supabase.table("bank_statements").select("id").eq("report_id", report_id).execute()
    if not statements.data:
        return {"status": "success", "data": []}
    
    statement_ids = [s["id"] for s in statements.data]
    
    txns = supabase.table("bank_transactions").select("id").in_("statement_id", statement_ids).execute()
    txn_ids = [t["id"] for t in txns.data] if txns.data else []
    
    if not txn_ids:
        return {"status": "success", "data": []}
        
    matches = supabase.table("bank_matches").select(
        "id, match_method, confidence, manual_review_required, ledger_entry_id, bank_transactions(*)"
    ).in_("bank_transaction_id", txn_ids).execute()
    
    ledger_ids = [m.get("ledger_entry_id") for m in matches.data if m.get("ledger_entry_id")]
    ledger_map = {}
    if ledger_ids:
        ledgers = supabase.table("raw_audit_facts").select(
            "id, party_name, ledger_name, amount, debit_credit, voucher_type, voucher_number, voucher_date, narration"
        ).in_("id", ledger_ids).execute()
        ledger_map = {lt["id"]: lt for lt in ledgers.data}
    
    formatted = []
    for m in matches.data:
        bt = m.get("bank_transactions", {})
        lt = ledger_map.get(m.get("ledger_entry_id"), {})
        
        match_status = 'PERFECT' if m.get("match_method") != 'NO_MATCH' and m.get("confidence") >= 90 else 'PARTIAL'
        
        formatted.append({
            "id": m.get("id"),
            "match_status": match_status,
            "match_score": m.get("confidence", 0) / 100.0,
            "tally_voucher_number": lt.get("voucher_number"),
            "tally_voucher_type": lt.get("voucher_type"),
            "tally_voucher_date": lt.get("voucher_date"),
            "tally_amount": lt.get("amount"),
            "tally_narration": lt.get("narration"),
            "tally_ledger_name": lt.get("ledger_name"),
            "tally_party_name": lt.get("party_name"),
            "tally_debit_credit": lt.get("debit_credit"),
            "bank_txn_date": bt.get("posting_date"),
            "bank_value_date": bt.get("value_date"),
            "bank_description": bt.get("narration"),
            "bank_withdrawal": bt.get("amount") if bt.get("dr_cr") == 'DR' else None,
            "bank_deposit": bt.get("amount") if bt.get("dr_cr") == 'CR' else None,
            "bank_balance": bt.get("running_balance"),
            "bank_reference": bt.get("reference_no")
        })

    return {"status": "success", "data": formatted}

@router.get("/evidence/{report_id}")
async def get_bank_evidence(report_id: str, supabase: Client = Depends(get_supabase)):
    viol_res = supabase.table("audit_violations").select("id").eq("report_id", report_id).execute()
    viol_ids = [v["id"] for v in viol_res.data] if viol_res.data else []
    
    if not viol_ids:
        return {"status": "success", "data": []}
        
    res = supabase.table("audit_bank_evidence").select("*").in_("violation_id", viol_ids).execute()
    return {"status": "success", "data": res.data}

@router.get("/fraud/{report_id}")
async def get_bank_fraud(report_id: str, supabase: Client = Depends(get_supabase)):
    return {"status": "success", "data": []}

class ManualReviewRequest(BaseModel):
    action: str
    ledger_entry_id: str = None
    remarks: str = None

@router.post("/review/{match_id}")
async def review_bank_match(match_id: str, req: ManualReviewRequest, supabase: Client = Depends(get_supabase)):
    if req.action == 'ASSOCIATE' and not req.ledger_entry_id:
        raise HTTPException(status_code=400, detail="ledger_entry_id is required to associate.")
        
    try:
        update_data = {
            "manual_review_required": False,
            "match_method": "MANUAL",
            "confidence": 100.0,
            "ledger_entry_id": req.ledger_entry_id if req.action == 'ASSOCIATE' else None
        }
        res = supabase.table("bank_matches").update(update_data).eq("id", match_id).execute()
        
        if not res.data:
            raise HTTPException(status_code=404, detail="Match not found")
            
        return {"status": "success", "message": f"Transaction manually {req.action.lower()}d."}
    except Exception as e:
        logger.error(f"Manual review failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/brs/{report_id}")
async def get_brs_data(report_id: str, supabase: Client = Depends(get_supabase)):
    try:
        # Fetch ONLY the most recent statement ID for this report
        stmt_res = supabase.table("bank_statements") \
            .select("id") \
            .eq("report_id", report_id) \
            .order("created_at", desc=True) \
            .limit(1) \
            .execute()

        if not stmt_res.data:
            return {"status": "success", "data": []}

        latest_stmt_id = stmt_res.data[0]["id"]

        # Query BRS records strictly for the active statement
        brs_res = supabase.table("bank_reconciliation") \
            .select("*") \
            .eq("statement_id", latest_stmt_id) \
            .execute()

        return {"status": "success", "data": brs_res.data or []}
    except Exception as e:
        logger.error(f"BRS fetch error: {e}")
        raise HTTPException(status_code=500, detail=str(e))