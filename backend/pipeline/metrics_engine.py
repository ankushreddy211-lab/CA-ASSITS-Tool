import os
import logging
from typing import Dict, Any, List, Optional
from supabase import create_client, Client
from datetime import datetime, timezone
from dotenv import load_dotenv

# =========================
# CONFIGURATION
# =========================
load_dotenv()

SUPABASE_URL: Optional[str] = os.getenv("SUPABASE_URL")
SUPABASE_KEY: Optional[str] = os.getenv("SUPABASE_KEY")

if not SUPABASE_URL or not SUPABASE_KEY:
    raise RuntimeError("Supabase configuration missing. Ensure SUPABASE_URL and SUPABASE_KEY are set.")

supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("assistca.metrics_engine")


# =========================================================
# METRICS ENGINE
# =========================================================
def run_metrics_engine(report_id: str) -> Dict[str, Any]:
    logger.info("▶️ Starting metrics engine for report_id=%s", report_id)

    # 1. FETCH REPORT
    report_res = supabase.table("audit_reports").select("snapshotted_turnover").eq("id", report_id).single().execute()
    report = report_res.data
    if not report:
        raise RuntimeError(f"Audit report not found for report_id={report_id}")
    turnover: float = float(report.get("snapshotted_turnover") or 0)

    # 2. FETCH EVENTS
    events = supabase.table("audit_events").select("mode, total_amount, txn_count, ledger_type, statutory_category").eq("report_id", report_id).execute().data or []

    # 3. FETCH VIOLATIONS - FIX: Explicitly select 'section' and 'voucher_date'
    violations = supabase.table("audit_violations").select("severity, section, amount, tax_impact, voucher_date").eq("report_id", report_id).execute().data or []
    total_disallowance, total_penalty, total_transactions = 0.0, 0.0, 0
    risk_distribution = {"CRITICAL": {"count": 0, "amount": 0.0}, "HIGH": {"count": 0, "amount": 0.0}, "MEDIUM": {"count": 0, "amount": 0.0}, "LOW": {"count": 0, "amount": 0.0}}
    section_summary = {}

    # ---------------------------------------------------------
# metrics_engine.py -> run_metrics_engine
# ---------------------------------------------------------
    # 4. PROCESS VIOLATIONS
    for v in violations:
        risk = v.get("severity", "LOW") 
        v_type = v.get("section") or "UNKNOWN"
        
        # 🚀 Use tax_impact if available, fallback to amount if not (for cash items)
        impact_amount = float(v.get("tax_impact") if v.get("tax_impact") is not None else v.get("amount", 0))
        ftype = "GENERAL" 

        if v_type in ["SEC_40_A_IA", "SEC_40A3", "SEC_36_1_VA", "SEC_40A2B"]:
            total_disallowance += impact_amount
            ftype = "DISALLOWANCE"
            
        elif v_type in ["SEC_269SS", "SEC_269T", "SEC_269ST"]:
            total_penalty += impact_amount
            ftype = "PENALTY"

        # 🚀 Now using the correct variable name
        if risk in risk_distribution:
            risk_distribution[risk]["count"] += 1
            risk_distribution[risk]["amount"] += impact_amount

        key = (v_type, ftype, risk)
        if key not in section_summary:
            section_summary[key] = {
                "section": v_type, 
                "finding_type": ftype, 
                "risk_level": risk, 
                "count": 0, 
                "amount": 0.0
            }
        
        section_summary[key]["count"] += 1
        section_summary[key]["amount"] += impact_amount

    # 5. PROCESS EVENTS (No logic changes)
    mode_exposure = {"CASH": {"transactions": 0, "amount": 0.0}, "BANK": {"transactions": 0, "amount": 0.0}}
    ledger_exposure = {"EXPENSE": 0.0, "INCOME": 0.0, "CAPITAL": 0.0}
    unmapped_ledgers_present = False

    for e in events:
        mode, amt, txn_count = e.get("mode", "UNKNOWN"), float(e.get("total_amount") or 0), int(e.get("txn_count") or 0)
        total_transactions += txn_count
        if mode in mode_exposure:
            mode_exposure[mode]["transactions"] += txn_count
            mode_exposure[mode]["amount"] += amt
        l_type = e.get("ledger_type", "UNKNOWN")
        if l_type in ledger_exposure: ledger_exposure[l_type] += amt
        if e.get("statutory_category") == "UNMAPPED": unmapped_ledgers_present = True

    # 6. CALCULATIONS
    total_vol = mode_exposure["CASH"]["amount"] + mode_exposure["BANK"]["amount"]
    cash_ratio = (mode_exposure["CASH"]["amount"] / total_vol) if total_vol > 0 else 0.0

    # FIX: Logic sync for red flags
    red_flags = {
        "high_cash_usage": cash_ratio > 0.25,
        "capital_cash_transactions": any(v.get("section") in ["SEC_269SS", "SEC_269T"] for v in violations),
        "unmapped_ledgers_present": unmapped_ledgers_present,
    }

    # 7. FINAL PERSISTENCE
    metrics = {
        "report_id": report_id,
        "turnover": turnover,
        "total_transactions": total_transactions,
        "total_disallowance": round(total_disallowance, 2), # Correctly displays ₹25,000
        "total_penalty_exposure": round(total_penalty, 2),
        "total_findings": len(violations),
        "cash_ratio": round(cash_ratio, 4),
        "risk_score": (risk_distribution["CRITICAL"]["count"] * 5 + risk_distribution["HIGH"]["count"] * 3),
        "risk_distribution": risk_distribution,
        "section_summary": list(section_summary.values()),
        "mode_exposure": mode_exposure,
        "ledger_exposure": ledger_exposure,
        "red_flags": red_flags,
        
    }

    supabase.table("audit_metrics").delete().eq("report_id", report_id).execute()
    supabase.table("audit_metrics").insert(metrics).execute()

    logger.info("✅ Metrics engine complete for report_id=%s", report_id)
    return metrics