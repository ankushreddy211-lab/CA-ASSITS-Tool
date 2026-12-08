import logging
import os
import xml.etree.ElementTree as ET
from app.local_supabase import LocalSupabaseClient

logger = logging.getLogger("assistca.tally_worker")

def process_tally_xml(import_id: str, storage_path: str):
    """
    Parses Tally XML file saved in storage and inserts tally_ledgers / raw_audit_facts into SQLite.
    """
    logger.info(f"Processing Tally XML import {import_id} from {storage_path}")
    supabase = LocalSupabaseClient()
    
    file_path = os.path.join("tmp_storage", "audit_vault", storage_path)
    if not os.path.exists(file_path):
        # Fallback to direct path or tmp_uploads
        for candidate in [storage_path, os.path.join("tmp_uploads", os.path.basename(storage_path))]:
            if os.path.exists(candidate):
                file_path = candidate
                break

    if not os.path.exists(file_path):
        logger.error(f"Tally XML file not found at {file_path}")
        supabase.table("tally_imports").update({"status": "failed"}).eq("id", import_id).execute()
        return

    try:
        tree = ET.parse(file_path)
        root = tree.getroot()
        
        # Extract report_id from tally_imports
        imp_res = supabase.table("tally_imports").select("*").eq("id", import_id).execute()
        if not imp_res.data:
            return
        report_id = imp_res.data[0]["report_id"]
        
        # Search for ledgers in XML
        ledgers = set()
        for elem in root.iter():
            tag = elem.tag.upper()
            if "LEDGER" in tag or "PARTY" in tag or "ACCOUNT" in tag:
                name = elem.get("NAME") or elem.text
                if name and isinstance(name, str) and len(name.strip()) > 1:
                    ledgers.add(name.strip())
                    
        # Write ledgers
        tally_ledger_rows = [
            {"import_id": import_id, "name": lname, "parent": "Primary", "closing_balance": 0.0}
            for lname in ledgers
        ]
        if tally_ledger_rows:
            supabase.table("tally_ledgers").insert(tally_ledger_rows).execute()
            
        mapping_rows = [
            {
                "report_id": report_id,
                "ledger_name": lname,
                "statutory_category": "UNMAPPED",
                "ledger_type": "UNMAPPED",
                "is_capital_item": False,
                "is_related_party": False,
                "is_6dd_exempt": False,
                "msme_category": "NONE",
                "is_43b_item": False
            }
            for lname in ledgers
        ]
        if mapping_rows:
            supabase.table("ledger_mappings").insert(mapping_rows).execute()

        supabase.table("tally_imports").update({"status": "completed"}).eq("id", import_id).execute()
        supabase.table("audit_reports").update({"status": "ingested", "fact_count": len(ledgers)}).eq("id", report_id).execute()
        logger.info(f"Successfully processed Tally XML {import_id}: extracted {len(ledgers)} ledgers.")
    except Exception as e:
        logger.error(f"Failed processing Tally XML: {e}")
        supabase.table("tally_imports").update({"status": "failed"}).eq("id", import_id).execute()
        supabase.table("audit_reports").update({"status": "failed"}).eq("id", report_id).execute()
