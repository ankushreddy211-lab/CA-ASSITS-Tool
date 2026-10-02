import { useState, useRef, useEffect } from "react";
import Layout from "@/components/layout/Layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { UploadCloud, FileType, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import api from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function TallyImport() {
  const { reportId } = useParams<{ reportId: string }>();
  
  const [searchParams] = useSearchParams();
  const preSelectedClientId = searchParams.get("clientId");
  
  const [file, setFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [importStatus, setImportStatus] = useState<any>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const [clients, setClients] = useState<any[]>([]);
  const [clientContext, setClientContext] = useState({
    clientId: preSelectedClientId || "",
    fy: "2024-25",
    ay: "2025-26",
    type: "Tax Audit (Sec 44AB)"
  });

  useEffect(() => {
    const fetchClients = async () => {
      try {
        const res = await api.get("/clients");
        if (res.data) {
          setClients(res.data);
        }
      } catch (e) {}
    };
    fetchClients();
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selected = e.target.files[0];
      if (!selected.name.endsWith(".xml")) {
        toast.error("Please upload a valid Tally XML file.");
        return;
      }
      setFile(selected);
    }
  };

  const handleUpload = async () => {
    if (!file) return;
    if (!reportId) {
      toast.error("Missing valid Report Context Identifier.");
      return;
    }

    if (!clientContext.clientId) {
      toast.error("Please select a client for this audit.");
      return;
    }

    try {
      setIsUploading(true);
      
      // 1. Upload directly to Supabase Storage using dynamic URL path parameters
      const storagePath = `tally_imports/${reportId}/${Date.now()}_${file.name}`;
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('audit_vault')
        .upload(storagePath, file);
        
      if (uploadError) {
        throw new Error(uploadError.message);
      }

      // 2. Ping Backend to trigger Celery Worker inside target context envelope
      const res = await api.post(`/tally/process-storage`, {
        report_id: reportId,
        storage_path: uploadData.path,
        file_name: file.name,
        client_id: clientContext.clientId,
        financial_year: clientContext.fy,
        assessment_year: clientContext.ay,
        audit_type: clientContext.type
      });
      
      const { import_id } = res.data;
      toast.success("Tally XML uploaded successfully to secure vault. Processing in background...");
      
      // Start polling lifecycle status
      pollStatus(import_id);
    } catch (err: any) {
      console.error(err);
      toast.error(`Upload failed: ${err.message}`);
      setIsUploading(false);
    }
  };

  const pollStatus = async (importId: string) => {
    const interval = setInterval(async () => {
      try {
        const res = await api.get(`/tally/${importId}/status`);
        setImportStatus(res.data);
        
        const currentStatus = String(res.data.status).toLowerCase();
        
        if (currentStatus === "completed" || currentStatus === "awaiting_mapping" || currentStatus === "failed") {
          clearInterval(interval);
          setIsUploading(false);
          
          if (currentStatus === "completed" || currentStatus === "awaiting_mapping") {
             toast.success("Tally XML imported successfully!");
          } else {
             toast.error(`Import failed: ${res.data.error_message || 'Unknown verification error'}`);
          }
        }
      } catch (e) {
        console.error("Polling error encountered:", e);
      }
    }, 2000);
  };

  return (
    <Layout>
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Tally Prime Import</h1>
          <p className="text-muted-foreground mt-1">Upload your Tally Prime XML export for automated processing.</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Upload XML File</CardTitle>
            <CardDescription>Support for up to 500MB Tally XML exports.</CardDescription>
          </CardHeader>
          <CardContent>
            
            <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100 space-y-4 mb-6">
              <h3 className="text-sm font-bold text-slate-700">Engagement Context</h3>
              
              <div className="space-y-2">
                <Label className="text-xs font-bold text-slate-700">Select Client</Label>
                <select 
                  className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
                  value={clientContext.clientId}
                  onChange={e => setClientContext({...clientContext, clientId: e.target.value})}
                >
                  <option value="" disabled>-- Select a Client --</option>
                  {clients.map(c => (
                    <option key={c.id} value={c.id}>{c.name} (PAN: {c.pan_number})</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-xs font-bold text-slate-700">Financial Year</Label>
                  <Input value={clientContext.fy} onChange={e => setClientContext({...clientContext, fy: e.target.value})} className="bg-white" />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-bold text-slate-700">Audit Type</Label>
                  <select 
                    className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
                    value={clientContext.type}
                    onChange={e => setClientContext({...clientContext, type: e.target.value})}
                  >
                    <option value="Tax Audit (Sec 44AB)">Tax Audit (Sec 44AB)</option>
                    <option value="Statutory Audit">Statutory Audit</option>
                    <option value="Internal Audit">Internal Audit</option>
                  </select>
                </div>
              </div>
            </div>

             <div 
              className="border-2 border-dashed rounded-lg p-12 text-center hover:bg-muted/50 transition-colors cursor-pointer"
              onClick={() => fileInputRef.current?.click()}
            >
              <input 
                type="file" 
                ref={fileInputRef} 
                className="hidden" 
                accept=".xml" 
                onChange={handleFileChange} 
              />
              <div className="flex flex-col items-center justify-center space-y-4">
                <div className="p-4 bg-primary/10 rounded-full">
                  <UploadCloud className="w-8 h-8 text-primary" />
                </div>
                {file ? (
                  <div className="space-y-1">
                    <p className="text-sm font-medium">{file.name}</p>
                    <p className="text-xs text-muted-foreground">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <p className="text-sm font-medium">Click to upload or drag and drop</p>
                    <p className="text-xs text-muted-foreground">Tally XML export only (max. 500MB)</p>
                  </div>
                )}
              </div>
            </div>

            {file && (
              <div className="mt-6 flex justify-end">
                <Button onClick={handleUpload} disabled={isUploading || !clientContext.clientId}>
                  {isUploading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Uploading...
                    </>
                  ) : (
                    "Start Import"
                  )}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {importStatus && (
          <Card>
            <CardHeader>
              <CardTitle>Import Status</CardTitle>
            </CardHeader>
            <CardContent>
               <div className="space-y-4">
                 <div className="flex justify-between items-center p-4 border rounded-lg">
                    <div>
                      <p className="font-medium">File Name</p>
                      <p className="text-sm text-muted-foreground">{importStatus.file_name}</p>
                    </div>
                    <div>
                      <p className="font-medium">Status</p>
                      <p className="text-sm uppercase font-bold text-primary">{importStatus.status}</p>
                    </div>
                    <div>
                      <p className="font-medium">Vouchers Processed</p>
                      <p className="text-sm font-mono font-bold">{importStatus.total_vouchers || 0}</p>
                    </div>
                 </div>
                 
                 {(String(importStatus.status).toLowerCase() === "completed" || String(importStatus.status).toLowerCase() === "awaiting_mapping") && (
                    <Button onClick={() => navigate(`/mapping/${importStatus.report_id}`)} className="w-full font-bold uppercase tracking-wide">
                       Continue to Ledger Mapping
                    </Button>
                 )}
               </div>
            </CardContent>
          </Card>
        )}

      </div>
    </Layout>
  );
}