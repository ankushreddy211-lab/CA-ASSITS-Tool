import json
import logging
from typing import Dict, Any, List
import pandas as pd
from supabase import Client

logger = logging.getLogger("Assist-CA.GSTRecon")

def run_gst_reconciliation(report_id: str, file_bytes: bytes, supabase_client: Client) -> Dict[str, Any]:
    try:
        data = json.loads(file_bytes.decode('utf-8'))
        
        # If it's a single object vs an array
        if isinstance(data, dict):
            data = [data]
            
        total_gst_turnover = 0.0
        monthly_breakdown = []
        
        for record in data:
            period = record.get("ret_period", "Unknown")
            # GSTR-3B schema: sup_details -> osup_det -> txval
            txval = 0.0
            try:
                txval = float(record.get("sup_details", {}).get("osup_det", {}).get("txval", 0.0))
            except Exception:
                pass
                
            total_gst_turnover += txval
            monthly_breakdown.append({
                "period": period,
                "gst_turnover": txval
            })
            
        # Fetch Sales from raw_audit_facts for this report
        response = supabase_client.table("raw_audit_facts").select("voucher_date, amount, debit, credit").eq("report_id", report_id).eq("voucher_type", "Sales").execute()
        
        sales_records = response.data or []
        
        # In Tally, Sales are usually Credits. So we sum credits and subtract debits.
        total_tally_turnover = sum(float(r.get("credit", 0)) - float(r.get("debit", 0)) for r in sales_records)
        
        variance = abs(total_tally_turnover - total_gst_turnover)
        
        return {
            "gst_turnover": total_gst_turnover,
            "tally_turnover": total_tally_turnover,
            "variance": variance,
            "monthly_breakdown": monthly_breakdown,
            "sales_voucher_count": len(sales_records)
        }
        
    except Exception as e:
        logger.error(f"GST Reconciliation Error: {str(e)}")
        raise e
