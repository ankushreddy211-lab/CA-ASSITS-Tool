import re
from typing import List, Dict, Any

KEYWORD_RULES = [
    (r"\b(tds|194c|contractor|subcontractor|freight|transport|advertis)\b", "SEC_40_A_IA_194C", 0.90),
    (r"\b(professional|legal|consultancy|technical|194j|audit fee)\b", "SEC_40_A_IA_194J", 0.90),
    (r"\b(rent|lease|tenancy|194i)\b", "SEC_40_A_IA_194I", 0.90),
    (r"\b(commission|brokerage|194h)\b", "SEC_40_A_IA_194H", 0.90),
    (r"\b(interest|finance cost|bank interest|194a)\b", "SEC_40_A_IA_194A", 0.85),
    (r"\b(cash|petty cash)\b", "SEC_40A3", 0.95),
    (r"\b(director|remuneration|relative|partner|related party)\b", "SEC_40A2B", 0.85),
    (r"\b(pf|provident fund|epf|esi|employee state insurance)\b", "36_1_VA_PF_EMPLOYEE", 0.90),
    (r"\b(msme|micro|small enterprise)\b", "SEC_43B_H_MSME_VENDOR", 0.85),
    (r"\b(gst payable|customs duty|excise duty|tax payable)\b", "SEC_43B_STATUTORY_LIABILITY", 0.85),
]

def auto_map_ledgers(ledgers: List[str]) -> Dict[str, Dict[str, Any]]:
    """
    Deterministic rule-based mapping from ledger names to statutory categories.
    Returns: {ledger_name: {"statutory_category": cat, "confidence": conf, "rationale": ...}}
    """
    results: Dict[str, Dict[str, Any]] = {}
    for ledger in ledgers:
        if not ledger:
            continue
        cleaned = ledger.strip().lower()
        matched = False
        for pattern, category, confidence in KEYWORD_RULES:
            if re.search(pattern, cleaned):
                results[ledger] = {
                    "statutory_category": category,
                    "confidence": confidence,
                    "rationale": f"Matched pattern '{pattern}'"
                }
                matched = True
                break
        if not matched:
            results[ledger] = {
                "statutory_category": "UNMAPPED",
                "confidence": 0.0,
                "rationale": "No statutory pattern matched"
            }
    return results
