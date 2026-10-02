import logging
from typing import List, Dict, Any, Optional
from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, Field
from supabase import Client
import uuid

from app.deps import get_supabase, get_current_user

router = APIRouter(prefix="/clients", tags=["Client Management"])
logger = logging.getLogger("assistca.clients")

# ---------------------------
# Models
# ---------------------------
class ClientCreate(BaseModel):
    name: str = Field(..., min_length=2, description="Legal Name of the Entity")
    pan_number: str = Field(..., min_length=10, max_length=10, description="10-digit PAN")
    entity_type: str = Field(...)
    industry: Optional[str] = Field(None)

class ClientResponse(ClientCreate):
    id: str
    created_at: str
    updated_at: str

class ClientDetailResponse(ClientResponse):
    audits: List[Dict[str, Any]] = []

# ---------------------------
# Routes
# ---------------------------

@router.get("", response_model=List[ClientResponse])
async def get_clients(supabase: Client = Depends(get_supabase), current_user_id: str = Depends(get_current_user)):
    """Fetch all clients belonging to the authenticated user."""
    try:
        user_id_str = current_user_id.user_id if hasattr(current_user_id, "user_id") else str(current_user_id)
        # Since RLS is active, this automatically filters by user_id
        response = supabase.table("clients").select("*").order("created_at", desc=True).execute()
        return response.data
    except Exception as e:
        logger.error(f"Error fetching clients: {str(e)}")
        raise HTTPException(status_code=500, detail="Internal Server Error fetching clients")

@router.post("", response_model=ClientResponse)
async def create_client(payload: ClientCreate, supabase: Client = Depends(get_supabase), current_user_id: str = Depends(get_current_user)):
    """Create a new client with PAN uniqueness validation."""
    try:
        pan = payload.pan_number.strip().upper()
        user_id_str = current_user_id.user_id if hasattr(current_user_id, "user_id") else str(current_user_id)
        
        # Check uniqueness manually for better error messages (though DB constraint exists)
        existing = supabase.table("clients").select("id").eq("user_id", user_id_str).eq("pan_number", pan).execute()
        if existing.data and len(existing.data) > 0:
            raise HTTPException(status_code=400, detail=f"A client with PAN {pan} already exists in your firm.")

        now = datetime.now(timezone.utc).isoformat()
        
        insert_data = {
            "id": str(uuid.uuid4()),
            "user_id": user_id_str,
            "name": payload.name.strip(),
            "pan_number": pan,
            "entity_type": payload.entity_type,
            "industry": payload.industry,
            "created_at": now,
            "updated_at": now
        }
        
        response = supabase.table("clients").insert(insert_data).execute()
        if not response.data:
            raise HTTPException(status_code=500, detail="Failed to create client record")
            
        return response.data[0]
        
    except HTTPException as he:
        raise he
    except Exception as e:
        logger.error(f"Error creating client: {str(e)}")
        # Handle unique constraint violation from DB if it bypassed the check
        if "unique constraint" in str(e).lower() or "duplicate key" in str(e).lower():
             raise HTTPException(status_code=400, detail="A client with this PAN already exists in your workspace.")
        raise HTTPException(status_code=500, detail="Internal Server Error creating client")

@router.get("/{client_id}", response_model=ClientDetailResponse)
async def get_client_details(client_id: str, supabase: Client = Depends(get_supabase), current_user_id: str = Depends(get_current_user)):
    """Fetch single client details and their audit history."""
    try:
        # Fetch client
        client_res = supabase.table("clients").select("*").eq("id", client_id).execute()
        if not client_res.data:
            raise HTTPException(status_code=404, detail="Client not found")
            
        client = client_res.data[0]
        
        # Fetch audit history
        audits_res = supabase.table("audit_reports").select("id, filename, status, financial_year, assessment_year, audit_type, created_at, updated_at").eq("client_id", client_id).order("created_at", desc=True).execute()
        
        client["audits"] = audits_res.data or []
        
        return client
        
    except HTTPException as he:
        raise he
    except Exception as e:
        logger.error(f"Error fetching client {client_id}: {str(e)}")
        raise HTTPException(status_code=500, detail="Internal Server Error fetching client details")
