import logging
import os
from datetime import datetime, timezone
from typing import Any, Dict, List

import numpy as np
import pandas as pd
from dotenv import load_dotenv
from supabase import Client, create_client
from uuid import uuid5, NAMESPACE_URL

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")

supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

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

def normalize_voucher_date(val):
    """Always returns clean 'YYYY-MM-DD' string"""
    if val is None or str(val).strip().lower() in ["nan", "n/a", "", "none"]:
        return "1900-01-01"

    try:
        dt = pd.to_datetime(val, errors="coerce", dayfirst=False)
        if pd.isna(dt):
            return "1900-01-01"

        current_year = datetime.now().year
        if dt.year < 2000 or dt.year > current_year + 1:
            return "1900-01-01"

        return dt.strftime("%Y-%m-%d")   # ← Always string
    except Exception:
        return "1900-01-01"


def _normalize_text(value: Any) -> str:
    if value is None or (isinstance(value, float) and np.isnan(value)):
        return ""
    return str(value).strip()


def _normalize_name(value: Any) -> str:
    return _normalize_text(value).lower()

def _normalize_mode(raw_mode: Any) -> str:
    normalized = _normalize_text(raw_mode).lower()

    if not normalized:
        return "UNKNOWN"

    # STRICT keyword matching only (no substring guessing)
    if normalized in ["cash", "cash payment", "cash txn"]:
        return "CASH"

    if normalized in ["bank", "bank transfer", "neft", "rtgs", "imps"]:
        return "BANK"

    if normalized in ["card", "debit card", "credit card"]:
        return "CARD"

    if normalized in ["upi", "gpay", "phonepe", "paytm"]:
        return "UPI"

    return "UNKNOWN"


def _make_deterministic_event_id(report_id: str, row: pd.Series) -> str:
    key = "|".join([
        str(report_id),
        str(row.get("voucher_date", "")),
        str(row.get("ledger_name", "")),
        str(row.get("ledger_type", "")),
        str(row.get("statutory_category", "")),
        str(row.get("mode", "")),
        str(row.get("dr_cr", "")),
        f"{float(row.get('total_amount', 0.0)):.2f}",
        str(row.get("is_6dd_exempt", False)),
        str(row.get("msme_category", "NONE")),
        # 🚀 ADDED: Inject row_index position to keep the compiled UUID fully unique
        str(row.get("row_index", 0))
    ])
    return str(uuid5(NAMESPACE_URL, key))


def _make_datetime() -> str:
    return datetime.now(timezone.utc).isoformat()


def _build_dataframe_from_response(response: Dict[str, Any]) -> pd.DataFrame:
    rows = response.data or []
    if not isinstance(rows, list):
        raise RuntimeError("Unexpected Supabase response format")
    return pd.DataFrame(rows)


def _validate_and_prepare_facts(facts_df: pd.DataFrame, report_id: str) -> pd.DataFrame:
    required_cols = ["voucher_date", "ledger_name"]
    missing = [c for c in required_cols if c not in facts_df.columns]
    if missing:
        raise ValueError(f"Missing columns: {missing}")

    facts_df = facts_df.copy()

    facts_df["voucher_date"] = facts_df["voucher_date"].apply(normalize_voucher_date)

    invalid_count = (facts_df["voucher_date"] == "1900-01-01").sum()
    if invalid_count > 0:
        logger.warning(f"Report {report_id}: {invalid_count} rows had invalid voucher_date")

    facts_df["ledger_name"] = facts_df["ledger_name"].fillna("UNNAMED_LEDGER").astype(str).str.strip()
    facts_df["ledger_name_norm"] = facts_df["ledger_name"].apply(_normalize_name)

    for col in ["debit", "credit"]:
        facts_df[col] = pd.to_numeric(facts_df.get(col, 0), errors="coerce").fillna(0.0)

    facts_df["dr_cr"] = np.select(
        [facts_df["debit"] > 0, facts_df["credit"] > 0],
        ["DR", "CR"], default="NEUTRAL"
    )

    facts_df["total_amount"] = np.where(facts_df["dr_cr"] == "DR", facts_df["debit"], facts_df["credit"])
    facts_df.loc[facts_df["dr_cr"] == "NEUTRAL", "total_amount"] = 0.0

    facts_df["mode"] = facts_df.get("raw_mode", pd.Series("")).apply(_normalize_mode)

    return facts_df


def run_aggregation_pipeline(report_id: str) -> None:
    logger.info("▶️ Aggregation started for report_id=%s", report_id)

    raw_facts_resp = supabase.table(RAW_FACTS_TABLE).select("*").eq("report_id", report_id).execute()
    facts_df = _build_dataframe_from_response(raw_facts_resp)

    if facts_df.empty:
        raise RuntimeError("No raw facts found — aggregation aborted.")

    facts_df = _validate_and_prepare_facts(facts_df, report_id)
    logger.info("Processed raw facts: %d", len(facts_df))

    # Mapping
    mapping_resp = supabase.table(LEDGER_MAPPINGS_TABLE).select("*").eq("report_id", report_id).execute()
    mappings_df = _build_dataframe_from_response(mapping_resp)

    if not mappings_df.empty:
        mappings_df["ledger_name_norm"] = mappings_df.get("ledger_name", "").apply(_normalize_name)
        facts_df = facts_df.merge(mappings_df, on=["report_id", "ledger_name_norm"], how="left", suffixes=('', '_mapped'))

    # Fill defaults
    for col, default in [
        ("ledger_type", "UNMAPPED"),
        ("statutory_category", "UNMAPPED"),
        ("is_capital_item", False),
        ("is_related_party", False),
        ("is_6dd_exempt", False),
        ("msme_category", "NONE"),
        ("is_43b_item", False),
        # 🚀 FIX: Default safeguard parameter for our row positioning tracking tag
        ("row_index", 0),
    ]:
        if col not in facts_df.columns:
            facts_df[col] = default
        else:
            facts_df[col] = facts_df[col].fillna(default)

    if "related_party_excess" not in facts_df.columns:
        facts_df["related_party_excess"] = 0.0
    else:
        facts_df["related_party_excess"] = facts_df["related_party_excess"].fillna(0.0)

    # 🚀 FIX: Inject row_index strictly to prevent grouping alphabetic re-sorting
    group_cols = [
        "row_index", "voucher_date", "ledger_name", "ledger_type", 
        "statutory_category", "mode", "dr_cr", 
        "is_capital_item", "is_related_party",
        "is_6dd_exempt", "msme_category", "is_43b_item",
        "related_party_excess"
    ]

    events_df = (
        facts_df.groupby(group_cols, dropna=False, as_index=False)
        .agg(total_amount=("total_amount", "sum"), txn_count=("report_id", "size"))
    )
    
    # 🚀 CRITICAL FIX: Overwrite default key sorting to align with original spreadsheet rows
    events_df = events_df.sort_values(by=["row_index"]).reset_index(drop=True)

    # ====================== FINAL BULLETPROOF INSERT ======================
    supabase.table(AUDIT_EVENTS_TABLE).delete().eq("report_id", report_id).execute()

    now_ts = _make_datetime()
    rows = []

    for _, row in events_df.iterrows():
        vdate_str = str(row["voucher_date"]).strip()
        voucher_date = vdate_str[:10]

        if voucher_date == "1900-01-01" or len(voucher_date) != 10:
            continue

        rows.append({
            "id": _make_deterministic_event_id(report_id, row),
            "report_id": report_id,
            "voucher_date": voucher_date,
            "party_name": str(row["ledger_name"]),
            "ledger_type": row.get("ledger_type", "UNMAPPED"),
            "statutory_category": row.get("statutory_category", "UNMAPPED"),
            "mode": row.get("mode", "UNKNOWN"),
            "dr_cr": row.get("dr_cr", "NEUTRAL"),
            "total_amount": float(row["total_amount"]),
            "txn_count": int(row["txn_count"]),
            "is_capital_item": bool(row.get("is_capital_item", False)),
            "is_related_party": bool(row.get("is_related_party", False)),
            "is_6dd_exempt": bool(row.get("is_6dd_exempt", False)),
            "msme_category": str(row.get("msme_category", "NONE")),
            "is_43b_item": bool(row.get("is_43b_item", False)),
            "related_party_excess": float(row.get("related_party_excess", 0.0)),
            # 🚀 FIX: Push row_index through to audit_events schema columns
            "row_index": int(row.get("row_index", 0))
        })

    if rows:
        for i in range(0, len(rows), 500):
            supabase.table(AUDIT_EVENTS_TABLE).insert(rows[i:i+500]).execute()

    try:
        supabase.rpc("calculate_report_turnover", {"target_report_id": report_id}).execute()
    except Exception as e:
        logger.error("RPC failed: %s", e)

    logger.info("✅ Aggregation complete for report_id=%s", report_id)