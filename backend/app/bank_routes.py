from fastapi import APIRouter, UploadFile, File, Form
from typing import Dict, Any
import logging
from bank_verification.bank_registry import BankVerificationOrchestrator

router = APIRouter()

@router.post("/bank/verify")
async def verify_bank_statement(
    file: UploadFile = File(...),
    report_id: str = Form(...)
):
    """
    Endpoint to upload a bank statement and trigger the BVRE.
    In a real system, ledger_transactions and rules_violations would be fetched 
    from the database using the report_id.
    """
    logging.info(f"Received bank statement {file.filename} for report {report_id}")
    
    content = await file.read()
    content_str = content.decode('utf-8')
    
    orchestrator = BankVerificationOrchestrator()
    
    # Mocking DB fetch for ledger and violations
    mock_ledger = []
    mock_violations = []
    
    try:
        results = orchestrator.process_statement(content_str, file.filename, mock_ledger, mock_violations)
        return {"status": "success", "data": results}
    except Exception as e:
        logging.error(f"BVRE failed: {e}")
        return {"status": "error", "message": str(e)}
