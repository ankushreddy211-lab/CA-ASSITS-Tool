from fastapi import APIRouter, BackgroundTasks, Request, HTTPException
from orchestration.schema import StandardResponse
from orchestration.workflow_engine import AuditWorkflowEngine

router = APIRouter(prefix="/audit", tags=["Audit Orchestration"])

def run_audit_background(engine: AuditWorkflowEngine):
    """
    Simulates the background execution of the 6 engines using the Event Bus.
    """
    try:
        record = engine.initialize_workflow()
        
        # In a real system, these would be calls to the specific engines.
        # We simulate the exact Event Bus transitions here.
        engine.transition_state(record, new_state="IMPORTED", snapshot_key="import_manifest_id", snapshot_id="imp-uuid")
        engine.transition_state(record, new_state="MAPPED", snapshot_key="mapping_snapshot_id", snapshot_id="map-uuid")
        engine.transition_state(record, new_state="RULES_COMPLETED", snapshot_key="rule_execution_id", snapshot_id="rul-uuid")
        engine.transition_state(record, new_state="EVIDENCE_COMPLETED", snapshot_key="evidence_snapshot_id", snapshot_id="evi-uuid")
        engine.transition_state(record, new_state="REPORT_GENERATED", snapshot_key="report_manifest_id", snapshot_id="rep-uuid")
        
    except Exception as e:
        engine.fail_workflow(record, e)

@router.post("/run", response_model=StandardResponse)
async def trigger_audit(report_id: str, request: Request, bg_tasks: BackgroundTasks):
    """
    Asynchronously triggers the orchestration of the 6 enterprise engines.
    Returns immediately with an execution_id (ACCEPTED).
    """
    correlation_id = request.state.correlation_id
    
    # We would inject the actual supabase client here
    engine = AuditWorkflowEngine(supabase_client=None, report_id=report_id, correlation_id=correlation_id)
    
    if not engine.acquire_distributed_lock():
        raise HTTPException(status_code=409, detail="Audit already running for this report.")
    
    # Offload heavy lifting
    bg_tasks.add_task(run_audit_background, engine)
    
    return StandardResponse(
        status="ACCEPTED",
        data={"message": "Audit execution started in background."},
        metadata={"execution_id": engine.execution_id}
    )
