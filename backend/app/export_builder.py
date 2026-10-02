import hashlib
import json
from decimal import Decimal
from datetime import datetime
from typing import Dict, Any, List

class ExportDataIntegrityError(Exception):
    pass

class AuditExportSnapshot:
    """
    Constructs an immutable, deterministic snapshot of the reconciliation state.
    Enforces all math invariants and prevents silent data drops.
    """
    
    def __init__(self, report_id: str, supabase):
        self.report_id = report_id
        self.supabase = supabase
        self.generated_at = datetime.utcnow().isoformat() + "Z"
        
        # Internal storage
        self.metadata = {}
        self.metrics = {}
        self.transactions = []
        self.matches = []
        self.brs = []
        
        self._build_snapshot()
        self._verify_invariants()
        self._calculate_hash()

    def _build_snapshot(self):
        # 1. Fetch Report Metadata
        res = self.supabase.table("audit_reports").select("*").eq("id", self.report_id).execute()
        if not res.data:
            raise ValueError("REPORT_NOT_FOUND")
        report = res.data[0]
        
        # 2. Fetch Metrics (SSOT)
        m_res = self.supabase.table("bank_metrics_snapshots").select("*").eq("report_id", self.report_id).order("created_at", desc=True).limit(1).execute()
        if not m_res.data:
            raise ValueError("METRICS_NOT_FOUND")
        self.metrics = m_res.data[0]
        
        self.metadata = {
            "report_id": self.report_id,
            "statement_id": self.metrics.get("statement_id", "UNKNOWN"),
            "client_name": report.get("client_name", "Unknown Assessee"),
            "financial_period": report.get("financial_period", "N/A"),
            "generated_at": self.generated_at,
            "validation_status": "VALIDATED"
        }
        
        # 3. Fetch Transactions (Bank side)
        t_res = self.supabase.table("bank_transactions").select("*").eq("statement_id", self.metadata["statement_id"]).execute()
        self.transactions = t_res.data or []
        bank_txn_map = {str(t.get("id")): t for t in self.transactions}
        
        # 4. Fetch Book Transactions (Raw Audit Facts)
        b_res = self.supabase.table("raw_audit_facts").select("*").eq("report_id", self.report_id).execute()
        self.book_transactions = b_res.data or []
        book_txn_map = {str(b.get("id")): b for b in self.book_transactions}
        
        # 5. Fetch Matches & Manual Review (BRS Join Table)
        r_res = self.supabase.table("bank_reconciliation").select("*").eq("statement_id", self.metadata["statement_id"]).execute()
        raw_reconciliations = r_res.data or []
        
        # 6. Provenance Enrichment
        enriched_brs = []
        for r in raw_reconciliations:
            brs_item = dict(r)
            brs_item["exception_reason"] = r.get("notes", "No reason provided")
            
            if r.get("source_type") == "BANK" and r.get("transaction_id"):
                source = bank_txn_map.get(str(r["transaction_id"]), {})
                brs_item["date"] = source.get("value_date") or source.get("posting_date")
                brs_item["narration"] = source.get("narration")
                brs_item["reference"] = source.get("reference_no") or source.get("utr") or source.get("cheque_no")
                brs_item["source_transaction_id"] = source.get("canonical_transaction_id", r["transaction_id"])
                
            elif r.get("source_type") == "BOOK" and r.get("ledger_entry_id"):
                source = book_txn_map.get(str(r["ledger_entry_id"]), {})
                brs_item["date"] = source.get("voucher_date")
                brs_item["ledger_name"] = source.get("ledger_name")
                brs_item["voucher_number"] = source.get("voucher_no")
                brs_item["reference"] = source.get("narration")
                brs_item["source_transaction_id"] = r["ledger_entry_id"]
                
            enriched_brs.append(brs_item)

        # Deterministic sort for all records (by date, then ID)
        def _sort_key(r):
            return (r.get('date') or r.get('value_date') or r.get('transaction_date') or '', float(r.get('amount', 0)), r.get('id') or r.get('transaction_id') or '')
            
        self.transactions.sort(key=_sort_key)
        enriched_brs.sort(key=_sort_key)
        
        self.brs = enriched_brs
        
        # Separate matches from unmatched based on category
        self.matches = [r for r in self.brs if r.get('category') == 'MATCHED']
        self.unmatched = [r for r in self.brs if r.get('category') != 'MATCHED']

    def _verify_invariants(self):
        self.integrity_failures = []
        
        # Convert all amounts to Decimal strings
        for t in self.transactions:
            if 'amount' in t and t['amount'] is not None:
                t['amount_exact'] = str(Decimal(str(t['amount'])))
        for r in self.brs:
            if 'amount' in r and r['amount'] is not None:
                r['amount_exact'] = str(Decimal(str(r['amount'])))
                
        # Calculate derived counts
        total_bank = len(self.transactions)
        
        matched_bank = len([m for m in self.matches if m.get("source_type") == "BANK"])
        unmatched_bank = len([u for u in self.unmatched if u.get("source_type") == "BANK" and u.get("category") != "REVIEW_REQUIRED"])
        review_bank = len([r for r in self.unmatched if r.get("source_type") == "BANK" and r.get("category") == "REVIEW_REQUIRED"])
        
        # Enforce Bank Count Invariant
        if total_bank > 0:
            expected = matched_bank + unmatched_bank + review_bank
            if total_bank != expected:
                self.integrity_failures.append({
                    "invariant": "Bank Count Validation",
                    "expected": str(expected),
                    "actual": str(total_bank),
                    "difference": str(abs(total_bank - expected))
                })
        
        # Exclusivity & Resolution validation
        seen_txns = set()
        for item in self.brs:
            sid = item.get("source_transaction_id")
            if sid:
                if sid in seen_txns:
                    self.integrity_failures.append({
                        "invariant": "Exclusivity Check",
                        "expected": "1 appearance",
                        "actual": "Multiple",
                        "difference": "N/A"
                    })
                seen_txns.add(sid)
                
            stype = item.get("source_type")
            if stype not in ["BANK", "BOOK"]:
                self.integrity_failures.append({
                    "invariant": "Provenance Check",
                    "expected": "BANK or BOOK",
                    "actual": str(stype),
                    "difference": "N/A"
                })
                
            if item.get("category") == "REVIEW_REQUIRED" and not item.get("exception_reason"):
                self.integrity_failures.append({
                    "invariant": "Review Reason",
                    "expected": "Explicit Reason",
                    "actual": "Missing",
                    "difference": "N/A"
                })
                
        if self.integrity_failures:
            self.metadata["validation_status"] = "INVALID - DATA INTEGRITY FAILURE"
        else:
            if self.unmatched:
                self.metadata["validation_status"] = "FINAL WITH EXCEPTIONS"
            else:
                self.metadata["validation_status"] = "FINAL"

    def _calculate_hash(self):
        # Create a deterministic string representation of the snapshot
        canonical = json.dumps({
            "metadata": self.metadata,
            "metrics": self.metrics,
            "transactions": self.transactions,
            "brs": self.brs
        }, sort_keys=True, default=str)
        self.metadata["export_file_hash"] = hashlib.sha256(canonical.encode('utf-8')).hexdigest()

