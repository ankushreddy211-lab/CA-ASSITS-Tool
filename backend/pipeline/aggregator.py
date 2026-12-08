import logging
import os
import re
from datetime import datetime, timezone
from typing import Any, Dict, List
import time
import numpy as np
import pandas as pd
from app.deps import get_supabase
from uuid import uuid5, NAMESPACE_URL

supabase = get_supabase()

logger = logging.getLogger("assistca.aggregator")
logger.setLevel(logging.INFO)

AUDIT_REPORTS_TABLE = "audit_reports"
RAW_FACTS_TABLE = "raw_audit_facts"
LEDGER_MAPPINGS_TABLE = "ledger_mappings"
AUDIT_EVENTS_TABLE = "audit_events"

VALID_MODES: Dict[str, str] = {
    "cash": "CASH", "bank": "BANK", "upi": "UPI",
    "cheque": "CHEQUE", "check": "CHEQUE",
    "neft": "NEFT", "rtgs": "RTGS", "imps": "IMPS",
}
DEFAULT_MODE = "UNKNOWN"

def normalize_voucher_date(val: Any) -> str:
    """Always returns clean 'YYYY-MM-DD' string with strict sanity guards."""
    if val is None or str(val).strip().lower() in ["nan", "n/a", "", "none"]:
        return "1900-01-01"

    try:
        # 💻 REPLACE LINE 41 WITH THIS EXACT COMBINATION:
        dt = pd.to_datetime(val, errors="coerce", format="mixed", dayfirst=True)
        if pd.isna(dt):
            return "1900-01-01"

        current_year = datetime.now().year
        if dt.year < 2000 or dt.year > current_year + 1:
            return "1900-01-01"

        return dt.strftime("%Y-%m-%d")
    except Exception:
        return "1900-01-01"


def _normalize_text(value: Any) -> str:
    if value is None or (isinstance(value, float) and np.isnan(value)):
        return ""
    return str(value).strip()


def _normalize_name(value: Any) -> str:
    """Standardizes ledger names to uppercase and strips messy variations safely via regex boundaries."""
    cleaned = _normalize_text(value).upper()
    
    # FIX: Using regex word boundaries (\b) prevents destructive middle-string character alterations
    stop_words = ["PVT LTD", "LTD", "LLP", "AND CO", "COMPANY", "PARTNERS"]
    pattern = r'\b(' + '|'.join(stop_words) + r')\b'
    cleaned = re.sub(pattern, '', cleaned)
    
    return "".join(c for c in cleaned if c.isalnum() or c.isspace()).strip().lower()


def _normalize_mode_contextual(row: pd.Series) -> str:
    """Evaluates raw mode strings with a fallback to parent ledger and voucher types."""
    raw_mode = _normalize_text(row.get("raw_mode", "")).lower()
    narration = _normalize_text(row.get("narration", "")).lower()
    vch_type = _normalize_text(row.get("voucher_type", "")).lower()
    ledger_type = _normalize_text(row.get("ledger_type", "")).lower()

    if not raw_mode and not narration and not vch_type and not ledger_type:
        return "UNKNOWN"

    # Step 1: Vector-like quick evaluation scans
    if any(k in raw_mode for k in ["cash", "cash payment", "cash txn", "csh"]):
        return "CASH"
    if any(k in raw_mode for k in ["bank", "bank transfer", "neft", "rtgs", "imps", "ft"]):
        return "BANK"
    if any(k in raw_mode for k in ["card", "debit card", "credit card", "visa", "mastercard", "rupay"]):
        return "CARD"
    if any(k in raw_mode for k in ["upi", "gpay", "phonepe", "paytm", "qr"]):
        return "UPI"

    # Step 2: Contextual fallback if narration or column markers are implicit
    if "cash" in vch_type or "cash" in ledger_type or "cash" in narration:
        return "CASH"
    if "bank" in ledger_type or any(k in narration for k in ["neft", "rtgs", "imps", "cheque", "chq"]):
        return "BANK"
    if "upi" in narration or "qr" in narration:
        return "UPI"

    return "UNKNOWN"


def _normalize_incoming_headers(df: pd.DataFrame) -> pd.DataFrame:
    """Translates common spreadsheet variations into unified database column tags."""
    df = df.copy()
    df.columns = [str(c).strip().lower() for c in df.columns]
    
    alias_map = {
        "date": "voucher_date", "dt": "voucher_date", "data": "voucher_date",
        "ledger": "ledger_name", "particulars": "ledger_name", "account": "ledger_name",
        "voucher no": "voucher_no", "vch no": "voucher_no", "vchno": "voucher_no",
        "statutory category": "statutory_category", "mode": "raw_mode"
    }
    return df.rename(columns=alias_map)


def _make_deterministic_event_id(report_id: str, row: pd.Series) -> str:
    """Generates an immutable deterministic UUID hash for full traceability."""
    try:
        row_idx_val = str(int(float(row.get("row_index", 0))))
    except (ValueError, TypeError):
        row_idx_val = "0"

    key = "|".join([
        str(report_id),
        str(row.get("voucher_no", "N/A")),
        str(row.get("voucher_date", "")),
        str(row.get("ledger_name", "")),
        str(row.get("mode", "")),
        str(row.get("dr_cr", "")),
        f"{float(row.get('total_amount', 0.0)):.2f}",
        row_idx_val
    ])
    return str(uuid5(NAMESPACE_URL, key))


def _make_datetime() -> str:
    return datetime.now(timezone.utc).isoformat()


def _build_dataframe_from_response(response: Any) -> pd.DataFrame:
    rows = response.data or []
    if not isinstance(rows, list):
        raise RuntimeError("Unexpected Supabase response format")
    return pd.DataFrame(rows)


def _validate_and_prepare_facts(facts_df: pd.DataFrame, report_id: str) -> pd.DataFrame:
    # Fix: Run alias normalization before enforcing internal structural checks
    facts_df = _normalize_incoming_headers(facts_df)

    required_cols = ["voucher_date", "ledger_name"]
    missing = [c for c in required_cols if c not in facts_df.columns]
    if missing:
        raise ValueError(f"Missing required processing columns: {missing}")

    facts_df = facts_df.copy()
    facts_df["voucher_date"] = facts_df["voucher_date"].apply(normalize_voucher_date)

    invalid_count = (facts_df["voucher_date"] == "1900-01-01").sum()
    if invalid_count > 0:
        logger.warning(f"Report {report_id}: {invalid_count} rows had invalid voucher_date values.")

    facts_df["ledger_name"] = facts_df["ledger_name"].fillna("UNNAMED_LEDGER").astype(str).str.strip()
    facts_df["ledger_name_norm"] = facts_df["ledger_name"].apply(_normalize_name)

    if "voucher_no" in facts_df.columns:
        facts_df["voucher_no"] = facts_df["voucher_no"].fillna("N/A").astype(str)
    else:
        facts_df["voucher_no"] = "N/A"

    if "narration" in facts_df.columns:
        facts_df["narration"] = facts_df["narration"].fillna("").astype(str)
    else:
        facts_df["narration"] = ""

    for col in ["debit", "credit"]:
        if col in facts_df.columns:
            facts_df[col] = pd.to_numeric(facts_df[col], errors="coerce").fillna(0.0)
        else:
            facts_df[col] = 0.0

    facts_df["dr_cr"] = np.select(
        [facts_df["debit"] > 0, facts_df["credit"] > 0],
        ["DR", "CR"], default="NEUTRAL"
    )

    facts_df["total_amount"] = np.where(facts_df["dr_cr"] == "DR", facts_df["debit"], facts_df["credit"])
    facts_df.loc[facts_df["dr_cr"] == "NEUTRAL", "total_amount"] = 0.0

    return facts_df


def run_aggregation_pipeline(report_id: str) -> None:
    logger.info("▶️ Transaction extraction started for report_id=%s", report_id)

    raw_facts_resp = supabase.table(RAW_FACTS_TABLE).select("*").eq("report_id", report_id).execute()
    facts_df = _build_dataframe_from_response(raw_facts_resp)

    if facts_df.empty:
        raise RuntimeError("No raw facts found — extraction aborted.")

    facts_df = _validate_and_prepare_facts(facts_df, report_id)

    mapping_resp = supabase.table(LEDGER_MAPPINGS_TABLE).select("*").eq("report_id", report_id).execute()
    mappings_df = _build_dataframe_from_response(mapping_resp)

    if not mappings_df.empty:
        mappings_df["ledger_name_norm"] = mappings_df.get("ledger_name", "").apply(_normalize_name)
        facts_df = facts_df.merge(mappings_df, on=["report_id", "ledger_name_norm"], how="left", suffixes=('', '_mapped'))

    for col, default in [
        ("ledger_type", "UNMAPPED"),
        ("statutory_category", "UNMAPPED"),
        ("is_capital_item", False),
        ("is_related_party", False),
        ("is_6dd_exempt", False),
        ("msme_category", "NONE"),
        ("is_43b_item", False),
        ("row_index", 0),
    ]:
        if col not in facts_df.columns:
            facts_df[col] = default
        else:
            facts_df[col] = facts_df[col].fillna(default)

    facts_df["related_party_excess"] = facts_df.get("related_party_excess", pd.Series(0.0)).fillna(0.0)

    # Contextual resolution configuration calls
    facts_df["mode"] = facts_df.apply(_normalize_mode_contextual, axis=1)

    transactions_df = facts_df.sort_values(by=["row_index"]).reset_index(drop=True)

    # Clear outdated transaction snapshots
    supabase.table(AUDIT_EVENTS_TABLE).delete().eq("report_id", report_id).execute()

    rows_map = {}
    for idx, row in transactions_df.iterrows():
        vdate_str = str(row["voucher_date"]).strip()
        voucher_date = vdate_str[:10]

        if voucher_date == "1900-01-01" or len(voucher_date) != 10:
            continue

        # FIX: Force dynamic row index to absolute unique fallback values to eliminate collision risk
        if int(float(row.get("row_index", 0))) == 0:
            row["row_index"] = idx

        event_id = _make_deterministic_event_id(report_id, row)

        rows_map[event_id] = {
            "id": event_id,
            "report_id": report_id,
            "voucher_no": str(row["voucher_no"]),
            "voucher_date": voucher_date,
            "party_name": str(row["ledger_name"]),
            "ledger_type": row.get("ledger_type", "UNMAPPED"),
            "statutory_category": row.get("statutory_category", "UNMAPPED"),
            "mode": row.get("mode", "UNKNOWN"),
            "dr_cr": row.get("dr_cr", "NEUTRAL"),
            "total_amount": float(row["total_amount"]),
            "txn_count": 1, 
            "is_capital_item": bool(row.get("is_capital_item", False)),
            "is_related_party": bool(row.get("is_related_party", False)),
            "is_6dd_exempt": bool(row.get("is_6dd_exempt", False)),
            "msme_category": str(row.get("msme_category", "NONE")),
            "is_43b_item": bool(row.get("is_43b_item", False)),
            "related_party_excess": float(row.get("related_party_excess", 0.0)),
            "row_index": int(float(row.get("row_index", 0))),
            "narration": str(row["narration"])
        }

    final_rows = list(rows_map.values())

    if final_rows:
        for i in range(0, len(final_rows), 500):
            supabase.table(AUDIT_EVENTS_TABLE).upsert(final_rows[i:i+500]).execute()
    try:
        supabase.rpc("calculate_report_turnover", {"target_report_id": report_id}).execute()
    except Exception as e:
        logger.error("Database calculation RPC execution failed: %s", e)

    logger.info("✅ Transaction preservation pipeline complete for report_id=%s", report_id)