import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import Layout from "@/components/layout/Layout";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Building2, FileText, ChevronRight, Loader2, Plus, PlayCircle } from "lucide-react";
import { supabase } from "@/lib/supabase";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default function ClientDetails() {
  const { clientId } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  
  const [client, setClient] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchClient = async () => {
      try {
        setLoading(true);
        const { data: { session } } = await supabase.auth.getSession();
        const res = await fetch(`http://localhost:8000/clients/${clientId}`, {
          headers: { Authorization: `Bearer ${session?.access_token}` }
        });
        
        if (!res.ok) throw new Error("Failed to load client details");
        
        const data = await res.json();
        setClient(data);
      } catch (e: any) {
        toast({ title: "Error", description: e.message, variant: "destructive" });
        navigate("/clients");
      } finally {
        setLoading(false);
      }
    };
    
    if (clientId) fetchClient();
  }, [clientId]);

  if (loading) {
    return (
      <Layout session={null}>
        <div className="min-h-screen flex items-center justify-center bg-slate-50">
          <Loader2 className="w-10 h-10 animate-spin text-primary" />
        </div>
      </Layout>
    );
  }

  if (!client) return null;

  return (
    <Layout session={null}>
      <div className="py-8 bg-slate-50 min-h-screen">
        <div className="container mx-auto px-4 max-w-5xl">
          
          <Button variant="ghost" onClick={() => navigate('/clients')} className="mb-6 -ml-4 text-slate-500 hover:text-slate-900 rounded-xl">
            <ArrowLeft className="w-4 h-4 mr-2" /> Back to Directory
          </Button>

          {/* Client Header Card */}
          <Card className="border-none shadow-xl shadow-slate-200/50 rounded-[2rem] overflow-hidden bg-white mb-8">
            <div className="p-8 flex flex-col md:flex-row gap-6 md:items-center justify-between">
              <div className="flex items-start gap-6">
                <div className="w-20 h-20 rounded-2xl bg-slate-100 flex items-center justify-center shrink-0">
                  <Building2 className="w-10 h-10 text-slate-400" />
                </div>
                <div>
                  <h1 className="text-3xl font-black uppercase tracking-tighter text-slate-900">{client.name}</h1>
                  <div className="flex flex-wrap items-center gap-3 mt-2">
                    <span className="text-xs font-mono font-bold bg-slate-100 text-slate-600 px-3 py-1 rounded-full uppercase">
                      PAN: {client.pan_number}
                    </span>
                    <span className="text-xs font-bold bg-blue-50 text-blue-700 px-3 py-1 rounded-full uppercase border border-blue-100">
                      {client.entity_type}
                    </span>
                    <span className="text-xs font-bold bg-slate-50 text-slate-500 px-3 py-1 rounded-full uppercase border border-slate-200">
                      Industry: {client.industry || "N/A"}
                    </span>
                  </div>
                </div>
              </div>
              
              <Button onClick={() => navigate(`/upload?clientId=${client.id}`)} className="h-12 rounded-xl font-bold px-8 shadow-md">
                <Plus className="w-4 h-4 mr-2" /> New Audit Engagement
              </Button>
            </div>
          </Card>

          {/* Audit History */}
          <h2 className="text-xl font-black uppercase italic tracking-tighter text-slate-900 mb-6 flex items-center gap-2">
            <FileText className="w-5 h-5 text-primary" /> Engagement History
          </h2>

          <Card className="border-none shadow-xl shadow-slate-200/50 rounded-[2rem] overflow-hidden bg-white">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-50/80">
                  <TableRow className="border-none hover:bg-transparent">
                    <TableHead className="text-[10px] font-black uppercase py-5 pl-8 text-slate-500">Financial Year</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-slate-500">Audit Type</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-slate-500">Status</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-slate-500">Date Initiated</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-slate-500 text-right pr-8">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {client.audits && client.audits.length > 0 ? (
                    client.audits.map((audit: any) => (
                      <TableRow key={audit.id} className="group hover:bg-slate-50/50 border-b border-slate-50 transition-colors">
                        <TableCell className="py-4 pl-8">
                          <span className="font-black text-slate-900 text-sm uppercase">{audit.financial_year || "Unknown"}</span>
                          {audit.assessment_year && (
                            <div className="text-[10px] text-slate-400 font-bold tracking-widest mt-0.5">AY {audit.assessment_year}</div>
                          )}
                        </TableCell>
                        <TableCell>
                          <span className="text-xs font-bold text-slate-600 bg-slate-100 px-3 py-1 rounded-full uppercase tracking-wider">
                            {audit.audit_type || "Tax Audit"}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className={`text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-lg border ${
                            audit.status === 'ready' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 
                            audit.status === 'queued' ? 'bg-amber-50 text-amber-700 border-amber-200' : 
                            'bg-blue-50 text-blue-700 border-blue-200'
                          }`}>
                            {audit.status}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="text-xs font-mono font-bold text-slate-500">
                            {new Date(audit.created_at).toLocaleDateString()}
                          </span>
                        </TableCell>
                        <TableCell className="text-right pr-8">
                          <Button 
                            variant="ghost" 
                            size="sm"
                            className="text-primary hover:bg-primary/10 font-bold rounded-xl h-9"
                            onClick={() => {
                              const status = audit.status;
                              localStorage.setItem("last_audit_id", audit.id);
                              
                              if (status === 'awaiting_mapping') {
                                navigate(`/ledger-mapping`);
                              } else {
                                navigate(`/audit-results/${audit.id}`);
                              }
                            }}
                          >
                            <PlayCircle className="w-4 h-4 mr-2" /> Resume
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={5} className="h-48 text-center text-slate-400 text-xs font-bold uppercase tracking-widest">
                        No audit engagements found for this client.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>

        </div>
      </div>
    </Layout>
  );
}
