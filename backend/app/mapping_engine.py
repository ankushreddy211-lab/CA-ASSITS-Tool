import os
import logging
from typing import List, Dict, Any
from fastapi import APIRouter, HTTPException, Depends
from supabase import create_client
from pydantic import BaseModel

from mapping.mapping_engine import CentralMappingEngine

router = APIRouter(prefix="/mapping", tags=["Mapping Memory Engine"])
logger = logging.getLogger("assistca.mapping_engine")

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")
supabase = create_client(SUPABASE_URL, SUPABASE_KEY)

class MapRequest(BaseModel):
    firm_id: str
    ledgers: List[Dict[str, Any]]

@router.post("/auto-map")
async def auto_map_ledgers(req: MapRequest):
    """
    100% Deterministic Engine Router. Zero Fuzzy Math.
    Outputs the strictly defined Canonical LedgerMappingResult.
    """
    try:
        engine = CentralMappingEngine(supabase, req.firm_id)
        
        raw_ledger_names = [l.get("ledger_name", "") for l in req.ledgers]
        mapping_results = engine.map_dataset(raw_ledger_names)
        
        # Convert to Pydantic dicts for JSON serialization
        results_payload = [r.dict() for r in mapping_results]
        
        auto_approved = sum(1 for r in mapping_results if r.confidence_score >= 100.0)
        
        return {
            "total_processed": len(raw_ledger_names),
            "auto_approved": auto_approved,
            "results": results_payload
        }
    except Exception as e:
        logger.error(f"Deterministic mapping failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/learn")
async def store_mapping_memory(firm_id: str, raw_ledger_name: str, mapped_section: str):
    """
    Upserts a human-approved ledger mapping into the memory engine.
    """
    try:
        supabase.rpc(
            "upsert_ledger_mapping_memory",
            {
                "p_firm_id": firm_id, 
                "p_raw_ledger_name": raw_ledger_name,
                "p_mapped_section": mapped_section
            }
        ).execute()
        
        return {"status": "success", "message": "Memory updated"}
    except Exception as e:
        logger.error(f"Failed to update mapping memory: {e}")
        raise HTTPException(status_code=500, detail="Internal server error updating memory engine.")
