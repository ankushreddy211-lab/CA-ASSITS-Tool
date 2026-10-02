import logging
from datetime import datetime, timezone
from worker import celery_app
from supabase import create_client
import os

from app.main import get_supabase
from pipeline.aggregator import run_aggregation_pipeline
from rules.rules_engine import run_rules_engine
from pipeline.metrics_engine import run_metrics_engine

logger = logging.getLogger(__name__)

@celery_app.task(bind=True, max_retries=3)
def process_audit_pipeline(self, report_id: str):
    """
    Executes the entire audit calculation pipeline as a background Celery task.
    This frees up the FastAPI event loop entirely.
    """
    SUPABASE_URL = os.getenv("SUPABASE_URL", "")
    SUPABASE_KEY = os.getenv("SUPABASE_KEY", "")
    
    if not SUPABASE_URL or not SUPABASE_KEY:
        logger.error("Missing Supabase credentials for Celery worker.")
        return {"status": "error", "message": "Missing credentials"}

    supabase = create_client(SUPABASE_URL, SUPABASE_KEY)

    try:
        logger.info(f"Starting Celery Pipeline for Report: {report_id}")
        
        # Run the vectorized aggregation
        run_aggregation_pipeline(report_id)
        
        # Run the rules engine (disallowances/penalties)
        run_rules_engine(report_id)
        
        # Calculate final metrics
        run_metrics_engine(report_id)
        
        supabase.table("audit_reports").update({
            "status": "ready", 
            "updated_at": datetime.now(timezone.utc).isoformat()
        }).eq("id", report_id).execute()
        
        logger.info(f"Successfully completed Celery Pipeline for Report: {report_id}")
        return {"report_id": report_id, "status": "success"}

    except Exception as e:
        logger.error(f"Celery Pipeline execution failed for report {report_id}: {e}")
        try:
            supabase.table("audit_reports").update({
                "status": "failed", 
                "updated_at": datetime.now(timezone.utc).isoformat()
            }).eq("id", report_id).execute()
        except Exception as db_err:
            logger.error(f"Failed to update error status in DB: {db_err}")
        
        # Retry with exponential backoff if it fails (e.g. temporary DB lock)
        raise self.retry(exc=e, countdown=10 * (self.request.retries + 1))


@celery_app.task(bind=True, max_retries=2)
def process_large_upload_task(self, report_id: str, file_path: str, user_id: str, ext: str):
    """
    Background worker for chunked parsing of huge CSV/Excel files.
    """
    SUPABASE_URL = os.getenv("SUPABASE_URL", "")
    SUPABASE_KEY = os.getenv("SUPABASE_KEY", "")
    if not SUPABASE_URL or not SUPABASE_KEY:
        logger.error("Missing credentials for worker.")
        return
        
    supabase = create_client(SUPABASE_URL, SUPABASE_KEY)
    
    # We must mark it as processing
    supabase.table("audit_reports").update({"status": "processing"}).eq("id", report_id).execute()

    import pandas as pd
    from app.main import parse_row_to_raw_fact, validate_columns, insert_batch_with_retry, GLOBAL_BATCH_SIZE

    try:
        skipped_count = 0
        total_count = 0
        ordered_ledgers = []
        seen_ledgers = set()
        
        # Fetch report context
        report_res = supabase.table("audit_reports").select("*").eq("id", report_id).execute()
        if not report_res.data:
            logger.error("Report context missing.")
            return
        report_context = report_res.data[0]
        report_context["report_id"] = report_id
        
        from app.adapters.registry import AdapterRegistry
        
        try:
            adapter = AdapterRegistry.get_adapter(file_path, report_context)
            adapter.peek()
        except ValueError as ve:
            logger.error(f"Validation Error: {ve}")
            supabase.table("audit_reports").update({"status": "failed"}).eq("id", report_id).execute()
            return
            
        if adapter.manifest.adapter == "TallyXmlAdapter":
            import uuid
            
            storage_path = f"tally_imports/{report_id}/{report_id}_{ext}"
            try:
                supabase.storage.from_("audit_vault").remove([storage_path])
            except Exception:
                pass
                
            with open(file_path, "rb") as f:
                supabase.storage.from_("audit_vault").upload(storage_path, f.read())
            
            import_id = str(uuid.uuid4())
            supabase.table("tally_imports").insert({
                "id": import_id,
                "report_id": report_id,
                "file_name": report_context.get("filename", ""),
                "status": "pending",
                "workflow_state": {"phase": "DOWNLOADED"} 
            }).execute()
            
            from pipeline.workers.tally_worker import process_tally_xml
            try:
                process_tally_xml.delay(import_id, storage_path)
            except Exception as cel_err:
                logger.warning(f"Celery failed to enqueue Tally worker ({cel_err}). Running synchronously.")
                process_tally_xml(import_id, storage_path)
                
            if os.path.exists(file_path):
                try:
                    os.remove(file_path)
                except:
                    pass
                    
            logger.info(f"Delegated Tally XML {report_id} to Tally Worker.")
            return {"report_id": report_id, "status": "queued_for_tally"}
            
        rows = []
        for fact in adapter.parse_to_canonical():
            rows.append(fact)
            lname = fact["ledger_name"]
            if lname not in seen_ledgers:
                seen_ledgers.add(lname)
                ordered_ledgers.append(lname)
                
            if len(rows) >= GLOBAL_BATCH_SIZE:
                insert_batch_with_retry(supabase, "raw_audit_facts", rows)
                rows = []
                
        if rows:
            insert_batch_with_retry(supabase, "raw_audit_facts", rows)
            
        total_count = adapter.manifest.record_count
        skipped_count = adapter.manifest.rejected_count
        
        # Save IngestionManifest to DB or logs
        logger.info(f"Ingestion Manifest for {report_id}: {adapter.manifest.json()}")

        # Write unique ledgers to ledger_mappings table so the frontend UI can list them
        if ordered_ledgers:
            mappings_to_insert = [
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
                for lname in ordered_ledgers
            ]
            # Batch upsert clean fallback insertion logic
            for i in range(0, len(mappings_to_insert), GLOBAL_BATCH_SIZE):
                insert_batch_with_retry(supabase, "ledger_mappings", mappings_to_insert[i:i + GLOBAL_BATCH_SIZE])

        if total_count == 0 or total_count == skipped_count:
            supabase.table("audit_reports").delete().eq("id", report_id).execute()
            logger.error("All rows invalid inside uploaded workbook document payload.")
            return

        supabase.table("audit_reports").update({
            "status": "ingested", 
            "fact_count": total_count, 
            "skipped_count": skipped_count,
            "updated_at": datetime.now(timezone.utc).isoformat()
        }).eq("id", report_id).execute()
        
        # Explicit garbage collection cleanup handling to drop open byte file locks on Windows
        if 'df' in locals():
            del df
        if os.path.exists(file_path):
            os.remove(file_path)
            
        logger.info(f"Successfully chunk-processed {total_count} rows for {report_id}")

    except Exception as e:
        logger.error(f"Worker ingestion failed: {e}")
        try:
            supabase.table("audit_reports").update({"status": "failed"}).eq("id", report_id).execute()
        except Exception as db_err:
            logger.error(f"Failed to update error status in DB: {db_err}")
        
        if 'chunk_iter' in locals() and hasattr(chunk_iter, 'close'):
            try:
                chunk_iter.close()
            except:
                pass
                
        # Safe cleanup loop handling Windows file handler block exceptions gracefully
        if os.path.exists(file_path):
            try:
                import gc
                gc.collect()  # Forces garbage collector invocation to release open file pointers
                os.remove(file_path)
            except Exception as rm_err:
                logger.error(f"Failed to remove {file_path}: {rm_err}")
                
        from fastapi import HTTPException
        if isinstance(e, HTTPException) and e.status_code == 400:
            return {"status": "error", "message": str(e.detail)}
            
        if isinstance(e, ValueError) or isinstance(e, FileNotFoundError):
            return {"status": "failed", "message": str(e)}
            
        raise self.retry(exc=e, countdown=5)