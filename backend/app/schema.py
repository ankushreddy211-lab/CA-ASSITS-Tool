from pydantic import BaseModel, Field
from typing import Optional
from datetime import date
from decimal import Decimal

class StgBankTransaction(BaseModel):
    id: str
    statement_id: str
    report_id: str
    transaction_date: str
    description: str
    withdrawal: Decimal = Decimal("0.00")
    deposit: Decimal = Decimal("0.00")
    balance: Optional[Decimal] = None
    bank_name: str = "UNKNOWN"
    confidence_score: float = 1.0

# Optional: define others as needed, e.g., StgInvoice, RawAuditFact
class RawAuditFact(BaseModel):
    id: str
    report_id: str
    voucher_no: str
    voucher_date: Optional[str] = None
    ledger_name: str
    narration: Optional[str] = None
    debit: Decimal = Decimal("0.00")
    credit: Decimal = Decimal("0.00")
    raw_mode: str
    raw_row: dict = Field(default_factory=dict)

# Dictionary mapping table names to their Pydantic definitions for automated checking
CANONICAL_SCHEMAS = {
    "stg_bank_transactions": StgBankTransaction,
    "raw_audit_facts": RawAuditFact,
}
