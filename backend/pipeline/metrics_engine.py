import os
import logging
from typing import Dict, Any, List, Optional
from app.deps import get_supabase
from datetime import datetime, timezone

supabase = get_supabase()

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("assistca.metrics_engine")


def run_metrics_engine(report_id: str) -> Dict[str, Any]:
    logger.info("▶️ Initializing metrics verification suite for report_id=%s", report_id)

    # 1. FETCH BASE LEVEL ASSESSEE METADATA
    report_res = supabase.table("audit_reports").select("snapshotted_turnover").eq("id", report_id).single().execute()
    report = report_res.data
    if not report:
        raise RuntimeError(f"Target audit record context not found for report_id={report_id}")
    turnover: float = float(report.get("snapshotted_turnover") or 0.0)

    # 2. FETCH EVERY PRESERVED INDIVIDUAL TRANSACTION VOUCHER
    events = supabase.table("audit_events").select("mode, total_amount, txn_count, ledger_type, statutory_category").eq("report_id", report_id).execute().data or []

    # 3. FETCH EXCEPTION DISCLOSURE ENTRIES
    violations = supabase.table("audit_violations").select("severity, section, amount, tax_impact, voucher_date").eq("report_id", report_id).execute().data or []
    
    total_disallowance, total_penalty, total_transactions = 0.0, 0.0, 0
    risk_distribution = {
        "High Risk": {"count": 0, "amount": 0.0},
        "Moderate Risk": {"count": 0, "amount": 0.0},
        "Review Recommended": {"count": 0, "amount": 0.0},
        "Exempt": {"count": 0, "amount": 0.0}
    }
    section_summary = {}

    # 4. TRANSLATE EXCEPTION METRICS VIA NON-DETERMINISTIC LITIGATION TERMS
    for v in violations:
        raw_severity = str(v.get("severity", "LOW")).upper()
        
        # 🚀 MAP RISK TIER TEXT TO BIG-4 ACCOUNTING STANDARD LABELS
        if raw_severity in ["CRITICAL", "HIGH"]:
            risk = "High Risk"
        elif raw_severity == "MEDIUM":
            risk = "Moderate Risk"
        else:
            risk = "Review Recommended"

        v_type = v.get("section") or "UNKNOWN"
        impact_amount = float(v.get("tax_impact") if v.get("tax_impact") is not None else v.get("amount", 0.0))
        ftype = "GENERAL"

        if v_type in ["SEC_40_A_IA", "SEC_40A3", "SEC_36_1_VA", "SEC_40A2B"]:
            total_disallowance += impact_amount
            ftype = "DISALLOWANCE"
        elif v_type in ["SEC_269SS", "SEC_269T", "SEC_269ST"]:
            total_penalty += impact_amount
            ftype = "PENALTY"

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

    # 5. PROCESS PRESERVED TRANSACTIONAL LOG PATTERNS
    mode_exposure = {"CASH": {"transactions": 0, "amount": 0.0}, "BANK": {"transactions": 0, "amount": 0.0}}
    ledger_exposure = {"EXPENSE": 0.0, "INCOME": 0.0, "CAPITAL": 0.0}
    unmapped_ledgers_present = False

    for e in events:
        mode = str(e.get("mode", "UNKNOWN")).upper()
        amt = float(e.get("total_amount") or 0.0)
        txn_count = int(e.get("txn_count") or 1)
        
        total_transactions += txn_count
        if mode in mode_exposure:
            mode_exposure[mode]["transactions"] += txn_count
            mode_exposure[mode]["amount"] += amt
            
        l_type = str(e.get("ledger_type", "UNKNOWN")).upper()
        if l_type in ledger_exposure: 
            ledger_exposure[l_type] += amt
            
        if e.get("statutory_category") == "UNMAPPED": 
            unmapped_ledgers_present = True

    # 6. STRATEGIC CALCULATIONS
    total_vol = mode_exposure["CASH"]["amount"] + mode_exposure["BANK"]["amount"]
    cash_ratio = (mode_exposure["CASH"]["amount"] / total_vol) if total_vol > 0 else 0.0

    red_flags = {
        "high_cash_usage": cash_ratio > 0.25,
        "capital_cash_transactions": any(v.get("section") in ["SEC_269SS", "SEC_269T"] for v in violations),
        "unmapped_ledgers_present": unmapped_ledgers_present,
    }

   # =========================================================================
    # PRODUCTION PATCH: ISOLATED METRIC RECONCILIATION GATE
    # =========================================================================
    
    # Isolate all violations categorized under cash compliance gates
    cash_sections = {"SEC_40A3", "SEC_269ST", "SEC_269SS", "SEC_269T"}
    
    # Sum up the absolute voucher face amounts that passed through these cash gates
    reconciled_high_risk_cash = sum(
        float(v.get("amount") or 0.0)
        for v in violations
        if v.get("section") in cash_sections
    )

    metrics = {
        "report_id": report_id,
        "turnover": turnover,
        "total_transactions": total_transactions,
        
        # 💡 FIXED: This card now pulls the complete, reconciled cash pool (₹20.50 L)
        "total_high_risk_cash": round(reconciled_high_risk_cash, 2), 
        
        "total_disallowance": round(total_disallowance, 2), 
        "total_penalty_exposure": round(total_penalty, 2),
        "total_findings": len(violations),
        "cash_ratio": round(cash_ratio, 4),
        "risk_score": (risk_distribution["High Risk"]["count"] * 4 + risk_distribution["Moderate Risk"]["count"] * 2),
        "risk_distribution": risk_distribution,
        "section_summary": list(section_summary.values()),
        "mode_exposure": mode_exposure,
        "ledger_exposure": ledger_exposure,
        "red_flags": red_flags,
    }

    # Re-commit seamlessly to your Supabase engine layout
    metrics_snapshot = metrics.copy()
    metrics_snapshot["created_at"] = datetime.now(timezone.utc).isoformat()
    supabase.table("audit_metrics").delete().eq("report_id", report_id).execute()
    supabase.table("audit_metrics").insert(metrics).execute()
    supabase.table("audit_metrics_snapshots").delete().eq("report_id", report_id).execute()
    supabase.table("audit_metrics_snapshots").insert(metrics_snapshot).execute()

    logger.info("✅ Metrics suite successfully calculated and locked down for report_id=%s", report_id)
    return metrics