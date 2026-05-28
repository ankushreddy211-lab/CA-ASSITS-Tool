import os
import logging
import uuid
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from typing import Any, Dict, List, Optional
import pandas as pd

from dotenv import load_dotenv
from supabase import Client, create_client

# =========================
# CONFIGURATION & CONSTANTS
# =========================
load_dotenv()

SUPABASE_URL: Optional[str] = os.getenv("SUPABASE_URL")
SUPABASE_KEY: Optional[str] = os.getenv("SUPABASE_KEY")

if not SUPABASE_URL or not SUPABASE_KEY:
    raise RuntimeError("Supabase configuration missing.")

supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

GLOBAL_BATCH_SIZE = 500
SEC_40A3_THRESHOLD = Decimal("10000")
SEC_269ST_THRESHOLD = Decimal("200000")
SEC_269SS_T_THRESHOLD = Decimal("20000")

VIOLATION_DESCRIPTIONS = {
    "SEC_40A3": "Cash expense over Rs. 10,000.",
    "SEC_269ST": "Cash receipt equal or above Rs. 2,00,000.",
    "SEC_269SS": "Cash loan/deposit receipt equal or above Rs. 20,000.",
    "SEC_269T": "Cash loan/deposit repayment equal or above Rs. 20,000.",
    "SEC_36_1_VA": "Employee PF/ESI contribution deposited after the statutory due date.",
    "SEC_40A2B": "Excessive or unreasonable payment made to a specified related party.",
}

CRITICAL_SECTIONS = {"SEC_269ST", "SEC_269T", "SEC_269SS"}

RULE_LOGGER = logging.getLogger("assistca.rules_engine")
logging.basicConfig(level=logging.INFO)

# =========================
# UTILITY HELPERS
# =========================

def normalize_voucher_date(val) -> str:
    """Safely extracts clean date from database timestamps to ISO YYYY-MM-DD strings."""
    try:
        raw_str = str(val).split("T")[0].strip()
        dt = pd.to_datetime(raw_str, errors="coerce")
        if pd.isna(dt):
            return "1900-01-01"
        return dt.strftime("%Y-%m-%d")
    except Exception:
        return "1900-01-01"


def format_iso_to_indian(iso_date_str: str) -> str:
    """Transforms an internal database YYYY-MM-DD string into your required DD-MM-YYYY string for UI/3CD reporting."""
    try:
        clean_date = str(iso_date_str).split("T")[0].strip()
        dt = pd.to_datetime(clean_date, errors="coerce")
        if pd.isna(dt):
            return "01-01-1900"
        return dt.strftime("%d-%m-%Y")
    except Exception:
        return "01-01-1900"


def _get_statutory_due_date_15th(voucher_date_str: str) -> Optional[str]:
    """Calculates the 15th day of the subsequent calendar month for YYYY-MM-DD strings."""
    try:
        dt = datetime.strptime(voucher_date_str, "%Y-%m-%d")
        
        if dt.month == 12:
            next_month = 1
            next_year = dt.year + 1
        else:
            next_month = dt.month + 1
            next_year = dt.year
            
        due_date = datetime(next_year, next_month, 15)
        return due_date.strftime("%Y-%m-%d")
    except Exception:
        return None


def _normalize_string(value: Any) -> str:
    """Safely converts input to a trimmed, uppercase string."""
    if value is None: return ""
    return str(value).strip().upper()


def _safe_decimal(value: Any) -> Optional[Decimal]:
    """Safely converts input to Decimal."""
    if value is None: return None
    try:
        clean_val = str(value).replace(",", "").replace("₹", "").strip()
        return Decimal(clean_val).quantize(Decimal("0.01"))
    except (InvalidOperation, ValueError, TypeError):
        return None


def _resolve_direction(raw_dr_cr: Any) -> Optional[str]:
    """Maps raw accounting sides to internal IN/OUT direction."""
    side = _normalize_string(raw_dr_cr)
    if side in {"DR", "OUT", "DEBIT"}:
        return "OUT"
    if side in {"CR", "IN", "CREDIT"}:
        return "IN"
    return None


def _build_violation_id(report_id: str, event_id: str, section: str) -> str:
    namespace = uuid.UUID("f6f3ac8a-6f52-4f34-8dc4-3f14c074f714")
    clean_event_str = str(event_id).strip().replace("-", "")
    return str(uuid.uuid5(namespace, f"{report_id}:{clean_event_str}:{section.strip().upper()}"))


# =========================
# CORE LOGIC
# =========================

def build_violation(report_id: str, event: Dict[str, Any], section_key: str, tax_impact_amount: Decimal, timestamp: str, custom_reasoning: Optional[str] = None) -> Dict[str, Any]:
    severity = "CRITICAL" if section_key in CRITICAL_SECTIONS else "HIGH"
    finding_type = "DISALLOWANCE" if section_key in ["SEC_40A3", "SEC_40_A_IA", "SEC_36_1_VA", "SEC_40A2B"] else "PENALTY"
    
    voucher_amount = Decimal(str(event.get("amount") or event.get("total_amount") or 0))
    raw_db_date = str(event.get("voucher_date") or "1900-01-01")

    return {
        "id": _build_violation_id(report_id, str(event.get("id", "")), section_key),
        "report_id": report_id,
        "event_id": str(event.get("id", "")),
        "voucher_date": raw_db_date,
        "party_name": event.get("party_name") or event.get("ledger_name") or "Unknown Ledger",
        "section": section_key,
        "amount": float(voucher_amount),         
        "tax_impact": float(tax_impact_amount), 
        "severity": severity,
        "finding_type": finding_type,
        "statutory_reasoning": custom_reasoning or VIOLATION_DESCRIPTIONS.get(section_key, f"Violation of {section_key}"),
    }


def _evaluate_event(report_id: str, event: Dict[str, Any], timestamp: str) -> List[Dict[str, Any]]:
    violations: List[Dict[str, Any]] = []
    
    selected_category = _normalize_string(event.get("statutory_category"))
    
    required_fields = ["id", "report_id", "total_amount", "voucher_date", "mode", "dr_cr", "ledger_type"]
    if any(event.get(f) is None for f in required_fields):
        return violations

    amount = _safe_decimal(event.get("total_amount"))
    if amount is None or amount <= 0:
        return violations

    mode = _normalize_string(event.get("mode"))
    is_cash_like = mode in ["CASH", "UNKNOWN"]

    direction = _resolve_direction(event.get("dr_cr"))
    if not direction:
        return violations

    ledger_type = _normalize_string(event.get("ledger_type"))
    is_capital_item = bool(event.get("is_capital_item"))
    is_6dd_exempt = bool(event.get("is_6dd_exempt"))
    
    is_related_party = bool(event.get("is_related_party"))
    related_party_excess = _safe_decimal(event.get("related_party_excess"))

    # =========================================================================
    # PRODUCTION ARCHITECTURE: Isolated Statutory Evaluation Routing Layer
    # =========================================================================

    # ROUTE 1: Section 40A(2)(b) - Excessive Related Party Payments
    if selected_category == "SEC_40A2B" or (is_related_party and direction == "OUT"):
        if related_party_excess is not None:
            impact_amt = related_party_excess
        else:
            impact_amt = amount
            
        # 🚀 UPDATE: Always log the structural finding payload to preserve the audit trail card even if excess input is 0!
        reason = f"Specified Related Party payment under Sec 40A(2)(b). Disallowed excess adjustment: Rs. {impact_amt}"
        violations.append(
            build_violation(report_id, event, "SEC_40A2B", impact_amt, timestamp, custom_reasoning=reason)
        )

    # ROUTE 2: Section 36(1)(va) - Employee Welfare Late Depositing Check
    elif selected_category == "SEC_36_1_VA" or ledger_type == "EMPLOYEE_BENEFIT_LIABILITY":
        if direction == "OUT":
            voucher_date_str = normalize_voucher_date(event.get("voucher_date"))
            due_date_str = _get_statutory_due_date_15th(voucher_date_str)
        
            if due_date_str and voucher_date_str != "1900-01-01":
                if voucher_date_str > due_date_str:
                    reason = f"Employee welfare contribution paid on {voucher_date_str}, missing statutory due date of {due_date_str}."
                    violations.append(
                        build_violation(report_id, event, "SEC_36_1_VA", amount, timestamp, custom_reasoning=reason)
                    )

    # ROUTE 3: Section 40(a)(ia) - Domestic TDS Defaults (Explicit Mappings)
    elif selected_category in ["SEC_40_A_IA", "SEC_40_A_IA_TDS_DOMESTIC"]:
        tax_impact_amount = amount * Decimal("0.30")
        violations.append(
            build_violation(report_id, event, "SEC_40_A_IA", tax_impact_amount, timestamp)
        )

    # ROUTE 4: High-Risk Cash Tracking Routing Modules
    elif is_cash_like:
        # Check A: Section 269SS/T - Loans/Deposits (Highest priority inside cash sub-routing)
        if (selected_category in {"SEC_269SS", "SEC_269T"} or \
            ledger_type in {"LIABILITY", "CAPITAL"} or is_capital_item):
            if amount >= SEC_269SS_T_THRESHOLD:
                section = "SEC_269SS" if direction == "IN" else "SEC_269T"
                if selected_category in {"SEC_269SS", "SEC_269T"}:
                    section = selected_category
                violations.append(
                    build_violation(report_id, event, section, amount, timestamp)
                )

        # Check B: Section 40A(3) - Commercial Cash Expense Volume Limits
        elif (selected_category == "SEC_40A3" or ledger_type == "EXPENSE") and direction == "OUT":
            # 🚀 UPDATE: Always compile the ledger block row. If shielded by Rule 6DD, lock tax impact down to exactly 0.00!
            tax_impact = Decimal("0.00") if is_6dd_exempt or amount <= SEC_40A3_THRESHOLD else amount
            violations.append(
                build_violation(report_id, event, "SEC_40A3", tax_impact, timestamp)
            )

        # Check C: Section 269ST - Catch-All General Business Cash Receipts
        elif (selected_category == "SEC_269ST" or (ledger_type not in {"UNMAPPED", ""} and direction == "IN")) and \
             amount >= SEC_269ST_THRESHOLD:
            violations.append(
                build_violation(report_id, event, "SEC_269ST", amount, timestamp)
            )

    return violations

def run_rules_engine(report_id: str) -> None:
    RULE_LOGGER.info("▶ ... Processing rules ...")
    now_iso = datetime.now(timezone.utc).isoformat()

    response = supabase.table("audit_events").select("*").eq("report_id", report_id).execute()
    events: List[Dict[str, Any]] = response.data or []
    
    events.sort(key=lambda x: int(x.get("row_index", 0)))

    violations: List[Dict[str, Any]] = []
    for event in events:
        violations.extend(_evaluate_event(report_id, event, now_iso))

    RULE_LOGGER.info("Processed %d events; identified %d violations.", len(events), len(violations))

    supabase.table("audit_violations").delete().eq("report_id", report_id).execute()
    
    if violations:
        unique_violations = {v['id']: v for v in violations}.values()
        batch_list = list(unique_violations)
        
        final_insert_data = []
        for v in batch_list:
            final_insert_data.append({
                "id": v.get("id"),
                "report_id": v.get("report_id"),
                "event_id": v.get("event_id"),
                "finding_type": v.get("finding_type"),
                "party_name": v.get("party_name"),
                "voucher_date": v.get("voucher_date"),
                "section": v.get("section"),
                "amount": float(v.get("amount", 0)),
                "tax_impact": float(v.get("tax_impact", 0)), 
                "severity": v.get("severity"),
                "statutory_reasoning": v.get("statutory_reasoning")
            })
        
        for i in range(0, len(final_insert_data), GLOBAL_BATCH_SIZE):
            batch = final_insert_data[i : i + GLOBAL_BATCH_SIZE]
            try:
                supabase.table("audit_violations").insert(batch).execute()
                RULE_LOGGER.info(f"Successfully committed {len(batch)} violations with Tax Impact")
            except Exception as e:
                RULE_LOGGER.error(f"Supabase Insertion Error: {str(e)}")