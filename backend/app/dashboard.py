from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from typing import List, Dict, Any, Optional
from datetime import datetime
from app.deps import get_current_user, get_supabase
from supabase import Client

router = APIRouter()

@router.get("/stats")
async def get_dashboard_stats(user: Any = Depends(get_current_user), supabase: Client = Depends(get_supabase)):
    try:
        user_id = getattr(user, 'user_id', None) or (user.get('user_id') if isinstance(user, dict) else str(user))
        # Get clients count
        clients_res = supabase.table("clients").select("id", count="exact").eq("user_id", user_id).execute()
        total_clients = clients_res.count if clients_res.count is not None else 0
        
        # Get all reports for user's clients
        # Since RLS is on, we'd normally just query audit_reports, but we're using service role here, 
        # so we need to filter by user_id on clients. Let's do a join or separate query.
        clients_list_res = supabase.table("clients").select("id").eq("user_id", user_id).execute()
        client_ids = [c["id"] for c in clients_list_res.data]
        
        if not client_ids:
            return {
                "total_clients": 0,
                "total_audits": 0,
                "draft_audits": 0,
                "completed_audits": 0
            }
            
        reports_res = supabase.table("audit_reports").select("id, status").in_("client_id", client_ids).execute()
        
        total_audits = len(reports_res.data)
        completed_audits = len([r for r in reports_res.data if r["status"] in ["completed", "ready", "exported"]])
        draft_audits = total_audits - completed_audits
        
        return {
            "total_clients": total_clients,
            "total_audits": total_audits,
            "draft_audits": draft_audits,
            "completed_audits": completed_audits
        }
    except Exception as e:
        print(f"Error fetching dashboard stats: {e}")
        raise HTTPException(status_code=500, detail="Error fetching dashboard stats")

@router.get("/recent-audits")
async def get_recent_audits(user: Any = Depends(get_current_user), supabase: Client = Depends(get_supabase)):
    try:
        user_id = getattr(user, 'user_id', None) or (user.get('user_id') if isinstance(user, dict) else str(user))
        clients_list_res = supabase.table("clients").select("id").eq("user_id", user_id).execute()
        client_ids = [c["id"] for c in clients_list_res.data]
        
        if not client_ids:
            return []
            
        reports_res = supabase.table("audit_reports").select(
            "id, filename, status, created_at, updated_at, financial_year, assessment_year, audit_type, client_id, clients(name)"
        ).in_("client_id", client_ids).order("updated_at", desc=True).limit(5).execute()
        
        return reports_res.data
    except Exception as e:
        print(f"Error fetching recent audits: {e}")
        raise HTTPException(status_code=500, detail="Error fetching recent audits")

@router.get("/recent-clients")
async def get_recent_clients(user: Any = Depends(get_current_user), supabase: Client = Depends(get_supabase)):
    try:
        user_id = getattr(user, 'user_id', None) or (user.get('user_id') if isinstance(user, dict) else str(user))
        clients_res = supabase.table("clients").select("*").eq("user_id", user_id).order("created_at", desc=True).limit(5).execute()
        
        client_ids = [c["id"] for c in clients_res.data]
        if not client_ids:
            return []
            
        # Get audit counts for these clients
        reports_res = supabase.table("audit_reports").select("id, client_id").in_("client_id", client_ids).execute()
        audit_counts = {}
        for r in reports_res.data:
            c_id = r["client_id"]
            audit_counts[c_id] = audit_counts.get(c_id, 0) + 1
            
        for c in clients_res.data:
            c["audit_count"] = audit_counts.get(c["id"], 0)
            
        return clients_res.data
    except Exception as e:
        print(f"Error fetching recent clients: {e}")
        raise HTTPException(status_code=500, detail="Error fetching recent clients")

@router.get("/pending-work")
async def get_pending_work(user: Any = Depends(get_current_user), supabase: Client = Depends(get_supabase)):
    try:
        user_id = getattr(user, 'user_id', None) or (user.get('user_id') if isinstance(user, dict) else str(user))
        clients_list_res = supabase.table("clients").select("id").eq("user_id", user_id).execute()
        client_ids = [c["id"] for c in clients_list_res.data]
        
        if not client_ids:
            return []
            
        # Pending works are audits not in completed/ready/exported
        pending_res = supabase.table("audit_reports").select(
            "id, filename, status, updated_at, client_id, clients(name)"
        ).in_("client_id", client_ids).neq("status", "completed").neq("status", "ready").order("updated_at", desc=True).limit(5).execute()
        
        return pending_res.data
    except Exception as e:
        print(f"Error fetching pending work: {e}")
        raise HTTPException(status_code=500, detail="Error fetching pending work")

@router.get("/activity")
async def get_recent_activity(user: Any = Depends(get_current_user), supabase: Client = Depends(get_supabase)):
    try:
        user_id = getattr(user, 'user_id', None) or (user.get('user_id') if isinstance(user, dict) else str(user))
        activities = []
        
        # 1. New clients
        clients_res = supabase.table("clients").select("id, name, created_at").eq("user_id", user_id).order("created_at", desc=True).limit(5).execute()
        for c in clients_res.data:
            activities.append({
                "type": "client_created",
                "title": f"Onboarded client: {c['name']}",
                "timestamp": c['created_at'],
                "id": c['id']
            })
            
        # 2. Audits
        clients_list_res = supabase.table("clients").select("id, name").eq("user_id", user_id).execute()
        client_map = {c["id"]: c["name"] for c in clients_list_res.data}
        client_ids = list(client_map.keys())
        
        if client_ids:
            reports_res = supabase.table("audit_reports").select("id, filename, status, created_at, updated_at, client_id").in_("client_id", client_ids).order("updated_at", desc=True).limit(10).execute()
            for r in reports_res.data:
                client_name = client_map.get(r['client_id'], "Unknown Client")
                # Audit creation
                activities.append({
                    "type": "audit_created",
                    "title": f"Started audit for {client_name}",
                    "timestamp": r['created_at'],
                    "id": r['id']
                })
                # If updated recently and not same as created
                if r['updated_at'] and r['updated_at'] != r['created_at']:
                    action = "Updated audit status"
                    if r['status'] == 'completed':
                        action = "Completed audit"
                    elif r['status'] == 'awaiting_mapping':
                        action = "Uploaded ledger data"
                        
                    activities.append({
                        "type": "audit_updated",
                        "title": f"{action} for {client_name}",
                        "timestamp": r['updated_at'],
                        "id": r['id']
                    })
        
        # Sort by timestamp desc and take top 10
        activities.sort(key=lambda x: x["timestamp"], reverse=True)
        return activities[:10]
    except Exception as e:
        print(f"Error fetching activity: {e}")
        raise HTTPException(status_code=500, detail="Error fetching activity")
