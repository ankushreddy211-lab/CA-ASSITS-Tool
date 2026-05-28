import io
import logging
import math
import os
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, Iterable, List, Optional, Set

import pandas as pd
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, HTTPException, Request, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, validator
from supabase import Client, create_client

# Local Imports
from . import exporter
from pipeline.aggregator import run_aggregation_pipeline
from pipeline.metrics_engine import run_metrics_engine
from rules.rules_engine import run_rules_engine

load_dotenv()

# ---------------------------
# 1. Constants
# ---------------------------
MAX_UPLOAD_SIZE_BYTES = 25 * 1024 * 1024  # 25 MiB
GLOBAL_BATCH_SIZE = 500
SUPPORTED_EXTENSIONS = {"csv", "xls", "xlsx"}
REQUIRED_LEDGER_COLS = {"ledger", "particulars", "account", "description"}
REQUIRED_AMOUNT_COLS = {"debit", "dr", "credit", "cr"}

logger = logging.getLogger("assistca.audit.gateway")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")

# ---------------------------
# 2. Pydantic Models
# ---------------------------
class IngestResponse(BaseModel):
    report_id: str
    status: str
    fact_count: int
    skipped_count: int
    ledgers: List[str]

class LedgerMappingItem(BaseModel):
    ledger_name: str
    statutory_category: Optional[str] = Field(default="UNMAPPED")
    ledger_type: Optional[str] = Field(default="UNMAPPED")
    is_capital_item: Optional[bool] = Field(default=False)
    is_related_party: Optional[bool] = Field(default=False)
    is_6dd_exempt: Optional[bool] = Field(default=False)
    msme_category: Optional[str] = Field(default="NONE")
    related_party_excess: Optional[float] = Field(default=0.0)

    @validator("ledger_name")
    def normalize_ledger_name(cls, value: str) -> str:
        if not value or not isinstance(value, str):
            raise ValueError("ledger_name is required")
        return value.strip()

class MappingPayload(BaseModel):
    report_id: str
    mappings: List[LedgerMappingItem]

class ErrorResponse(BaseModel):
    timestamp: str
    error: str
    detail: Optional[str] = None
    report_id: Optional[str] = None

# ---------------------------
# 3. App Initialization & DI
# ---------------------------
app = FastAPI(title="Assist-CA Ingestion Service v1.2")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)

app.include_router(exporter.router)

SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip()
SUPABASE_KEY = os.getenv("SUPABASE_KEY", "").strip()

if not SUPABASE_URL or not SUPABASE_KEY:
    raise RuntimeError("Supabase credentials missing.")

supabase_client: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

def get_supabase() -> Client:
    return supabase_client

# ---------------------------
# 4. Hardened Helpers
# ---------------------------

def normalize_date(val: Any) -> str:
    if val is None or str(val).strip().lower() in ["nan", "n/a", "", "none"]:
        return "1900-01-01"

    try:
        val_str = str(val).strip()
        
        # 🚀 EXCEL SERIAL NUMERIC CHECK: If it's a raw integer/float string (e.g., "46158")
        if val_str.replace('.', '', 1).isdigit():
            # Convert float strings like "46158.0" cleanly to integers
            serial_date = int(float(val_str))
            # Excel leap year bug adjustment logic handles base origin seamlessly 
            dt = pd.to_datetime(serial_date, unit='D', origin='1899-12-30')
        else:
            # Otherwise, use standard dayfirst=False parsing for normal text dates
            dt = pd.to_datetime(val_str, errors="coerce", dayfirst=False)

        if pd.isna(dt):
            return "1900-01-01"

        current_year = datetime.now().year
        if dt.year < 2000 or dt.year > current_year + 1:
            return "1900-01-01"

        return dt.strftime("%Y-%m-%d")
    except Exception:
        return "1900-01-01"
    
def to_float_safe(val: Any) -> float:
    try:
        if val is None or pd.isna(val): return 0.0
        cleaned = str(val).replace(",", "").replace("₹", "").strip()
        fval = float(cleaned)
        return fval if math.isfinite(fval) else 0.0
    except:
        return 0.0

def validate_columns(columns: Iterable[str]):
    normalized = {str(c).lower().strip().replace(" ", "").replace("_", "") for c in columns if c}
    if not any("date" in c for c in normalized):
        raise HTTPException(status_code=400, detail="Missing Date column")
    if not any(k in normalized for k in REQUIRED_LEDGER_COLS):
        raise HTTPException(status_code=400, detail="Missing Ledger column")
    if not any(k in normalized for k in ["debit", "dr", "credit", "cr"]):
        raise HTTPException(status_code=400, detail="Missing Amount column")

# 🚀 UPDATE: Added row_index tracking to the row parser helper
def parse_row_to_raw_fact(row: Any, report_id: str, row_index: int) -> Dict[str, Any]:
    raw_dict = row._asdict() if hasattr(row, '_asdict') else dict(row)
    rd = {str(k).lower().strip().replace(" ", "").replace("_", "").replace(".", ""): v for k, v in raw_dict.items()}
    
    raw_date = next((rd[k] for k in rd if "date" in k), None)
    voucher_date = normalize_date(raw_date)
    
    ledger_val = "Unknown"
    for k in ["ledger", "particulars", "account", "description"]:
        if rd.get(k):
            ledger_val = str(rd.get(k)).strip()
            break

    debit = to_float_safe(rd.get("debit") or rd.get("dr"))
    credit = to_float_safe(rd.get("credit") or rd.get("cr"))
    if debit < 0: credit, debit = abs(debit), 0.0
    elif credit < 0: debit, credit = abs(credit), 0.0

    ledger_lower = ledger_val.lower()
    words = set(ledger_lower.split())
    if any(k in words or k in ledger_lower for k in ["cash", "petty"]):
        mode = "CASH"
    elif any(k in words for k in ["bank", "hdfc", "sbi", "icici", "axis", "kotak", "pnb"]):
        mode = "BANK"
    elif any(k in words for k in ["upi", "neft", "rtgs", "imps", "razorpay"]):
        mode = "DIGITAL"
    else:
        mode = "UNKNOWN"

    return {
        "report_id": report_id, 
        "voucher_date": voucher_date, 
        "ledger_name": ledger_val,
        "debit": debit, 
        "credit": credit, 
        "raw_mode": mode,
        "row_index": row_index  # 🚀 Store chronological order position
    }

def insert_batch_with_retry(supabase: Client, table: str, rows: List[Dict[str, Any]]):
    if not rows: return
    try:
        supabase.table(table).insert(rows).execute()
    except Exception as e:
        logger.warning(f"Insert failed, retrying: {e}")
        try:
            supabase.table(table).insert(rows).execute()
        except Exception as e2:
            logger.error(f"FATAL: Batch insert failed after retry: {e2}")
            raise HTTPException(status_code=500, detail="Database write failure")

# ---------------------------
# 5. Global Exception Handler
# ---------------------------
@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    payload = ErrorResponse(
        timestamp=datetime.now(timezone.utc).isoformat(),
        error=str(exc.status_code),
        detail=str(exc.detail),
        report_id=getattr(request.state, "report_id", None),
    )
    return JSONResponse(status_code=exc.status_code, content=payload.dict(exclude_none=True))

# ---------------------------
# 6. Routes
# ---------------------------

@app.post("/audit/upload-init", response_model=IngestResponse)
async def upload_init(request: Request, file: UploadFile = File(...), supabase: Client = Depends(get_supabase)):
    report_id = str(uuid.uuid4())
    request.state.report_id = report_id
    filename = file.filename or "upload"
    
    ext = filename.split(".")[-1].lower() if "." in filename else ""
    if ext not in SUPPORTED_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"Unsupported file type .{ext}")

    contents = await file.read()
    if len(contents) > MAX_UPLOAD_SIZE_BYTES:
        raise HTTPException(status_code=413, detail="File too large (Max 25MB)")
    
    supabase.table("audit_reports").insert({
        "id": report_id, 
        "filename": filename, 
        "status": "ingesting",
    }).execute()

    buf = io.BytesIO(contents)
    
    for t in ["audit_metrics", "audit_violations", "audit_events", "ledger_mappings", "raw_audit_facts"]:
        supabase.table(t).delete().eq("report_id", report_id).execute()

    try:
        df = pd.read_csv(buf, dtype=str) if ext == "csv" else pd.read_excel(buf, dtype=str)
        df = df.where(pd.notnull(df), None)
        validate_columns(df.columns)

        rows, unique_ledgers = [], set()
        skipped_count = 0
        
        # 🚀 UPDATE: Use enumerate to safely extract the dataframe index sequence order
        for idx, row in enumerate(df.itertuples(index=False)):
            fact = parse_row_to_raw_fact(row, report_id, row_index=idx)
            if fact["voucher_date"] == "1900-01-01":
                skipped_count += 1
                continue
                
            rows.append(fact)
            unique_ledgers.add(fact["ledger_name"])
            
            if len(rows) >= GLOBAL_BATCH_SIZE:
                insert_batch_with_retry(supabase, "raw_audit_facts", rows)
                rows = []

        if not rows and len(df) > 0:
             supabase.table("audit_reports").delete().eq("id", report_id).execute()
             raise HTTPException(status_code=400, detail="All rows contain invalid dates.")

        if rows:
            insert_batch_with_retry(supabase, "raw_audit_facts", rows)
        
        # 🚀 UPDATE: Maintain spreadsheet layout sequence in the returned ledger array metadata payload
        ordered_ledgers = []
        seen = set()
        for r in rows:
            lname = r["ledger_name"]
            if lname not in seen:
                seen.add(lname)
                ordered_ledgers.append(lname)

        supabase.table("audit_reports").update({
            "status": "ingested", 
            "fact_count": len(df), 
            "skipped_count": skipped_count,
            "updated_at": datetime.now(timezone.utc).isoformat()
        }).eq("id", report_id).execute()

        return IngestResponse(
            report_id=report_id, status="ingested", 
            fact_count=len(df), skipped_count=skipped_count, 
            ledgers=ordered_ledgers  # 🚀 Swapped sorted() with spreadsheet tracking order
        )
    except Exception as e:
        supabase.table("audit_reports").update({"status": "failed"}).eq("id", report_id).execute()
        logger.error(f"Upload failed: {e}")
        if isinstance(e, HTTPException): raise e
        raise HTTPException(status_code=500, detail=f"Internal Processing Error: {str(e)}")
    
@app.get("/audit/{report_id}/mappings")
async def get_mappings(report_id: str, supabase: Client = Depends(get_supabase)) -> List[Dict[str, Any]]:
    response = supabase.table("ledger_mappings").select("*").eq("report_id", report_id).execute()
    return response.data or []

@app.post("/audit/{report_id}/confirm-mappings")
async def confirm_mappings(report_id: str, payload: MappingPayload, supabase: Client = Depends(get_supabase), request: Request = None):
    if request: request.state.report_id = report_id
    
    mapping_rows = []
    now = datetime.now(timezone.utc).isoformat()

    for mapping in payload.mappings:
        category = mapping.statutory_category
        
        # UNIVERSAL NORMALIZATION
        if category == 'SEC_40_A_IA_TDS_DOMESTIC': category = 'SEC_40_A_IA'
        elif category == 'SEC_40A_3_CASH': category = 'SEC_40A3'
        elif category == 'SEC_269T_REPAYMENT': category = 'SEC_269T'
        elif category == 'SEC_269SS_LOAN': category = 'SEC_269SS'
        elif category == 'SEC_269ST_RECEIPT': category = 'SEC_269ST'
        elif category == 'SEC_36_1_VA_LATE_PF': category = 'SEC_36_1_VA'
        elif category == 'SEC_40A2B_RELATED': category = 'SEC_40A2B'

        mapping_rows.append({
            "id": str(uuid.uuid4()), 
            "report_id": report_id, 
            "ledger_name": mapping.ledger_name.strip(),
            "ledger_type": mapping.ledger_type, 
            "statutory_category": category,
            "is_capital_item": mapping.is_capital_item, 
            "is_related_party": mapping.is_related_party,
            "is_6dd_exempt": mapping.is_6dd_exempt,
            "msme_category": mapping.msme_category or "NONE",
            "related_party_excess": float(mapping.related_party_excess or 0.0)
        })
    
    supabase.table("ledger_mappings").delete().eq("report_id", report_id).execute()
    if mapping_rows:
        for i in range(0, len(mapping_rows), GLOBAL_BATCH_SIZE):
            insert_batch_with_retry(supabase, "ledger_mappings", mapping_rows[i : i + GLOBAL_BATCH_SIZE])

    run_aggregation_pipeline(report_id)
    run_rules_engine(report_id)
    run_metrics_engine(report_id)
    
    supabase.table("audit_reports").update({"status": "ready", "updated_at": now}).eq("id", report_id).execute()
    return {"report_id": report_id, "status": "ready", "total_mapped": len(mapping_rows)}

@app.get("/audit/{report_id}/metrics")
async def get_metrics(report_id: str, supabase: Client = Depends(get_supabase)) -> Dict[str, Any]:
    response = supabase.table("audit_metrics").select("*").eq("report_id", report_id).execute()
    if not response.data: raise HTTPException(status_code=404, detail="Metrics unavailable")
    return response.data[0]

@app.get("/health")
async def health():
    return {"status": "ok", "service": "assistca-audit-engine", "time": datetime.now(timezone.utc).isoformat()}