import { useState, useEffect, useMemo } from "react";
import Layout from "@/components/layout/Layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Upload, CheckCircle2, Loader2, ArrowRight, ArrowLeft, ShieldCheck, AlertCircle, FileText, Calendar, Building, Settings } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { auditService, LedgerMapping, IngestionManifest } from "@/lib/audits";
import LedgerMapper from "@/components/audit/LedgerMapper";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { supabase } from "@/lib/supabase";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSearchParams } from "react-router-dom";

const MAX_FILE_SIZE_MB = 50;

// Generate Financial Years dynamically (2015-16 to 2026-27)
const generateFinancialYears = () => {
  const years = [];
  const currentYear = new Date().getFullYear();
  for (let y = currentYear + 1; y >= 2015; y--) {
    years.push(`${y}-${(y + 1).toString().slice(2)}`);
  }
  return years;
};

const UploadAudit = () => {
  const [file, setFile] = useState<File | null>(null);
  const [processing, setProcessing] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [step, setStep] = useState<'setup' | 'upload' | 'verify' | 'map'>('setup');
  
  const [manifest, setManifest] = useState<IngestionManifest | null>(null);
  const [initData, setInitData] = useState<{ reportId: string, ledgers: string[] } | null>(null);
  
  const [connectionError, setConnectionError] = useState(false);
  const [searchParams] = useSearchParams();
  const preSelectedClientId = searchParams.get("clientId");

  const [clients, setClients] = useState<any[]>([]);
  const [clientContext, setClientContext] = useState({
    clientId: preSelectedClientId || "",
    fy: "",
    type: "Tax Audit (Sec 44AB)"
  });

  const { toast } = useToast();
  const navigate = useNavigate();
  const financialYears = useMemo(() => generateFinancialYears(), []);

  // Derive Assessment Year
  const assessmentYear = useMemo(() => {
    if (!clientContext.fy) return "";
    const parts = clientContext.fy.split("-");
    const startYear = parseInt(parts[0]);
    const ayStart = startYear + 1;
    const ayEnd = parseInt(parts[1]) + 1;
    return `${ayStart}-${ayEnd.toString().padStart(2, '0')}`;
  }, [clientContext.fy]);

  useEffect(() => {
    const fetchClients = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const res = await fetch("http://localhost:8000/clients", {
          headers: { Authorization: `Bearer ${session?.access_token}` }
        });
        if (res.ok) {
          const data = await res.json();
          setClients(data);
        }
      } catch (e) {}
    };
    fetchClients();
  }, []);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (step === 'map' || step === 'verify' || processing) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [step, processing]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setConnectionError(false);
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0];
      const isValidExt = /\.(xlsx|xls|csv|xml)$/i.test(selectedFile.name);
      const isValidSize = selectedFile.size <= MAX_FILE_SIZE_MB * 1024 * 1024;

      if (!isValidExt) {
        toast({
          title: "Format Error",
          description: "Please upload a valid file (.xlsx, .xls, .csv, or .xml).",
          variant: "destructive",
        });
        return;
      }

      if (!isValidSize) {
        toast({
          title: "File Too Large",
          description: `Maximum allowed file size is ${MAX_FILE_SIZE_MB}MB.`,
          variant: "destructive",
        });
        return;
      }

      setFile(selectedFile);
      setUploadProgress(0);
      handleInitialUpload(selectedFile);
    }
  };

  const handleInitialUpload = async (selectedFile: File) => {
    setProcessing(true);
    setUploadProgress(0);
    setConnectionError(false);

    try {
      const data = await auditService.uploadSourceData(
        selectedFile,
        clientContext,
        (percent: number) => setUploadProgress(percent)
      );

      setManifest(data);
      setStep('verify');

    } catch (error: any) {
      console.error("Upload Error Details:", error);
      if (error.code === 'ERR_NETWORK' || error.message === 'Network Error') {
        setConnectionError(true);
      }
      toast({
        title: "Extraction Failed",
        description: error.response?.data?.detail || "Could not reach the audit engine. Please check the backend service.",
        variant: "destructive",
      });
      setFile(null);
    } finally {
      setProcessing(false);
    }
  };

  const handleStartAudit = async () => {
    if (!manifest) return;
    setProcessing(true);
    try {
      // 1. Trigger the background processing task
      await auditService.startIngestion(manifest.report_id);
      
      toast({
        title: "Audit Initiated",
        description: "Processing source data against canonical models...",
      });

      // 2. We use polling as fallback, but if it's Tally, we subscribe
      if (manifest.adapter === "TallyXmlAdapter") {
         subscribeToTally(manifest.report_id);
      } else {
         pollIngestionStatus(manifest.report_id);
      }

    } catch (error: any) {
      toast({
        title: "Startup Failed",
        description: error.response?.data?.detail || "Failed to start the ingestion engine.",
        variant: "destructive",
      });
      setProcessing(false);
    }
  };

  const subscribeToTally = (reportId: string) => {
     // Wait a short delay so the backend creates the tally_imports row
     setTimeout(async () => {
       const { data: tallyData } = await supabase.from("tally_imports").select("id, status").eq("report_id", reportId).maybeSingle();
       if (tallyData) {
         const currentStatus = tallyData.status;
         if (currentStatus === 'awaiting_mapping' || currentStatus === 'AWAITING_MAPPING') {
             transitionToMapping(reportId);
             return;
         } else if (currentStatus === 'completed' || currentStatus === 'COMMITTED') {
             navigate(`/audit-results/${reportId}`);
             return;
         } else if (currentStatus === 'duplicate' || currentStatus === 'failed' || currentStatus === 'FAILED' || currentStatus === 'DUPLICATE') {
             setProcessing(false);
             toast({ title: "Execution Failed", description: "Worker crashed or encountered malformed XML.", variant: "destructive" });
             return;
         }

         const channel = supabase.channel(`tally_tracker_${tallyData.id}`)
           .on('postgres_changes', { 
             event: 'UPDATE', 
             schema: 'public', 
             table: 'tally_imports', 
             filter: `id=eq.${tallyData.id}` 
           }, (payload) => {
             const status = payload.new.status;
             if (status === 'awaiting_mapping' || status === 'AWAITING_MAPPING') {
               channel.unsubscribe();
               transitionToMapping(reportId);
             } else if (status === 'completed' || status === 'COMMITTED') {
               channel.unsubscribe();
               navigate(`/audit-results/${reportId}`);
             } else if (status === 'duplicate' || status === 'failed' || status === 'FAILED' || status === 'DUPLICATE') {
               channel.unsubscribe();
               setProcessing(false);
               toast({ title: "Execution Failed", description: "Worker crashed or encountered malformed XML.", variant: "destructive" });
             }
           }).subscribe();
       } else {
         pollIngestionStatus(reportId);
       }
     }, 2000);
  };

  const pollIngestionStatus = (reportId: string) => {
    let attempts = 0;
    const pollInterval = setInterval(async () => {
      attempts++;
      if (attempts > 120) {
         clearInterval(pollInterval);
         setProcessing(false);
         toast({ title: "Timeout", description: "Processing taking too long. Please check Dashboard.", variant: "destructive" });
         return;
      }
      
      const { data: checkData } = await supabase.from("audit_reports").select("status").eq("id", reportId).maybeSingle();
      if (checkData) {
        const status = checkData.status;
        if (status === 'ingested' || status === 'awaiting_mapping') {
          clearInterval(pollInterval);
          transitionToMapping(reportId);
        } else if (status === 'failed') {
          clearInterval(pollInterval);
          toast({ title: "Execution Failed", description: "Worker crashed or encountered malformed data.", variant: "destructive" });
          setProcessing(false);
        }
      }
    }, 2000);
  };

  const transitionToMapping = async (reportId: string) => {
    const uniqueLedgers = await auditService.getUniqueLedgers(reportId);
    setInitData({ reportId: reportId, ledgers: uniqueLedgers });
    setProcessing(false);
    setStep('map');
  };

  const handleMappingConfirm = async (mappings: LedgerMapping[]) => {
    if (!initData) return;
    setProcessing(true);
    toast({
      title: "Deep Scan Initiated",
      description: "Running Heuristic Matching & TDS Cross-referencing...",
    });

    try {
      await auditService.confirmMappings(initData.reportId, mappings);
      toast({
        title: "Analysis Complete",
        description: "Relational risks and tax impacts have been calculated.",
      });
      navigate(`/bank-upload/${initData.reportId}`);
    } catch (error: any) {
      const isTimeout = error.code === 'ECONNABORTED';
      toast({
        title: isTimeout ? "Processing in Background" : "Analysis Failure",
        description: isTimeout 
          ? "Deep scan is taking longer than expected. We'll redirect you to Bank Upload while it finishes."
          : "Could not apply rules to the selected mappings.",
        variant: isTimeout ? "default" : "destructive",
      });
      if (isTimeout) navigate(`/bank-upload/${initData.reportId}`);
    } finally {
      setProcessing(false);
    }
  };

  const renderProgressStepper = () => (
    <div className="max-w-xl mx-auto mb-16 flex items-center justify-between relative">
      <div className="absolute top-5 left-0 w-full h-[3px] bg-slate-100 z-0" />
      <div 
        className="absolute top-5 left-0 h-[3px] bg-primary transition-all duration-700 z-0" 
        style={{ 
          width: step === 'setup' ? '0%' : step === 'upload' ? '33%' : step === 'verify' ? '66%' : '100%' 
        }}
      />
      
      {[
        { id: 'setup', num: '01', label: 'Engagement' },
        { id: 'upload', num: '02', label: 'Source' },
        { id: 'verify', num: '03', label: 'Verify' },
        { id: 'map', num: '04', label: 'Scan' }
      ].map((s, idx) => (
        <div key={s.id} className="relative z-10 flex flex-col items-center gap-3">
          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-sm font-black transition-all duration-500 
            ${step === s.id ? 'bg-primary text-white shadow-xl rotate-3' : 
              (step === 'map' && idx < 3) || (step === 'verify' && idx < 2) || (step === 'upload' && idx < 1) ? 'bg-green-500 text-white' : 'bg-slate-100 text-slate-400'}`}>
            {(step === 'map' && idx < 3) || (step === 'verify' && idx < 2) || (step === 'upload' && idx < 1) ? <CheckCircle2 className="w-6 h-6" /> : s.num}
          </div>
          <span className={`text-[11px] font-black uppercase tracking-[0.2em] ${step === s.id ? 'text-primary' : 'text-slate-400'}`}>
            {s.label}
          </span>
        </div>
      ))}
    </div>
  );

  return (
    <Layout>
      <div className="container mx-auto py-12 px-4 min-h-[90vh]">
        {renderProgressStepper()}

        {connectionError && (
          <Alert variant="destructive" className="max-w-2xl mx-auto mb-6 bg-red-50 border-red-200">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Engine Offline</AlertTitle>
            <AlertDescription>
              The audit engine is not responding. Ensure the backend service is running.
            </AlertDescription>
          </Alert>
        )}

        {step === 'setup' && (
          <div className="max-w-2xl mx-auto animate-in fade-in zoom-in-95 duration-500">
            <Card className="border-none shadow-[0_32px_64px_-16px_rgba(0,0,0,0.1)] rounded-[3rem] overflow-hidden">
              <CardHeader className="text-center pt-12 pb-8 bg-slate-50/50 border-b border-slate-100">
                <div className="mx-auto w-20 h-20 bg-white shadow-inner rounded-3xl flex items-center justify-center mb-6 border border-slate-100">
                  <Settings className="w-10 h-10 text-primary" />
                </div>
                <CardTitle className="text-5xl font-black tracking-tighter text-slate-900 uppercase italic leading-tight">
                  Engagement <br/> <span className="text-primary not-italic">Setup</span>
                </CardTitle>
                <CardDescription className="font-bold text-slate-400 text-xs uppercase tracking-widest mt-4">
                  Define Audit Boundaries
                </CardDescription>
              </CardHeader>
              <CardContent className="p-10 space-y-8">
                <div className="space-y-6">
                  <div className="space-y-2">
                    <Label className="text-xs font-bold text-slate-700">Client</Label>
                    <select 
                      className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
                      value={clientContext.clientId}
                      onChange={e => setClientContext({...clientContext, clientId: e.target.value})}
                    >
                      <option value="" disabled>-- Select Client --</option>
                      {clients.map(c => (
                        <option key={c.id} value={c.id}>{c.name} (PAN: {c.pan_number})</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label className="text-xs font-bold text-slate-700">Financial Year</Label>
                      <select 
                        className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
                        value={clientContext.fy}
                        onChange={e => setClientContext({...clientContext, fy: e.target.value})}
                      >
                        <option value="" disabled>-- Select FY --</option>
                        {financialYears.map(fy => (
                          <option key={fy} value={fy}>FY {fy}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-2">
                      <Label className="text-xs font-bold text-slate-700">Assessment Year</Label>
                      <Input value={assessmentYear ? `AY ${assessmentYear}` : '-- Auto Derived --'} disabled className="h-11 rounded-xl font-bold bg-slate-50 text-slate-500" />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs font-bold text-slate-700">Audit Type</Label>
                    <select 
                      className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
                      value={clientContext.type}
                      onChange={e => setClientContext({...clientContext, type: e.target.value})}
                    >
                      <option value="Tax Audit (Sec 44AB)">Tax Audit (Sec 44AB)</option>
                      <option value="Statutory Audit">Statutory Audit</option>
                      <option value="Internal Audit">Internal Audit</option>
                    </select>
                  </div>
                </div>
                <Button 
                  className="w-full h-16 text-lg font-black tracking-[0.2em] shadow-xl rounded-[1rem] uppercase" 
                  disabled={!clientContext.clientId || !clientContext.fy} 
                  onClick={() => setStep('upload')}
                >
                  Confirm Engagement <ArrowRight className="w-5 h-5 ml-2" />
                </Button>
              </CardContent>
            </Card>
          </div>
        )}

        {step === 'upload' && (
          <div className="max-w-2xl mx-auto animate-in fade-in slide-in-from-right-10 duration-500">
            <Card className="border-none shadow-[0_32px_64px_-16px_rgba(0,0,0,0.1)] rounded-[3rem] overflow-hidden">
              <CardHeader className="text-center pt-12 pb-8 bg-slate-50/50 border-b border-slate-100 relative">
                <Button variant="ghost" size="icon" className="absolute left-6 top-6" onClick={() => setStep('setup')}>
                  <ArrowLeft className="w-5 h-5 text-slate-400" />
                </Button>
                <div className="mx-auto w-20 h-20 bg-white shadow-inner rounded-3xl flex items-center justify-center mb-6 border border-slate-100">
                  <Upload className="w-10 h-10 text-primary" />
                </div>
                <CardTitle className="text-4xl font-black tracking-tighter text-slate-900 uppercase italic">
                  Source Data
                </CardTitle>
                <CardDescription className="font-bold text-slate-400 text-xs uppercase tracking-widest mt-2">
                  FY {clientContext.fy} | {clientContext.type}
                </CardDescription>
              </CardHeader>
              <CardContent className="p-10 space-y-8">
                <div className="group relative">
                  <input
                    type="file"
                    className="absolute inset-0 opacity-0 cursor-pointer z-20"
                    onChange={handleFileChange}
                    accept=".xlsx, .xls, .csv, .xml"
                    disabled={processing}
                  />
                  <div className={`w-full flex flex-col items-center justify-center border-4 border-dashed rounded-[2.5rem] p-16 transition-all duration-500 border-slate-100 bg-slate-50 group-hover:border-primary group-hover:bg-primary/5`}>
                    {processing ? (
                      <div className="text-center animate-in zoom-in">
                        <Loader2 className="w-12 h-12 animate-spin text-primary mx-auto mb-4" />
                        <p className="font-black text-slate-900 text-xl uppercase">Analyzing Format...</p>
                      </div>
                    ) : (
                      <div className="text-center group-hover:scale-105 transition-transform duration-500">
                        <p className="font-black text-slate-400 uppercase tracking-[0.2em] text-sm">Drop Accounting Data</p>
                        <p className="text-xs text-slate-300 font-bold mt-2 uppercase">.XLSX, .XLS, .CSV, or .XML</p>
                      </div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {step === 'verify' && manifest && (
          <div className="max-w-2xl mx-auto animate-in fade-in slide-in-from-right-10 duration-500">
            <Card className="border-none shadow-[0_32px_64px_-16px_rgba(0,0,0,0.1)] rounded-[3rem] overflow-hidden">
              <CardHeader className="pt-12 pb-8 bg-slate-50/50 border-b border-slate-100 text-center relative">
                <Button variant="ghost" size="icon" className="absolute left-6 top-6" onClick={() => { setStep('upload'); setManifest(null); }}>
                  <ArrowLeft className="w-5 h-5 text-slate-400" />
                </Button>
                <div className="mx-auto w-20 h-20 bg-green-500 shadow-lg rounded-3xl flex items-center justify-center mb-6">
                  <ShieldCheck className="w-10 h-10 text-white" />
                </div>
                <CardTitle className="text-3xl font-black tracking-tighter text-slate-900 uppercase">
                  Pre-Ingestion Verification
                </CardTitle>
                <CardDescription className="font-bold text-slate-500 text-sm mt-2">
                  Review detected invariants before committing to the engine.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-10 space-y-8">
                
                <div className="grid grid-cols-2 gap-6">
                  <div className="bg-slate-50 p-5 rounded-2xl border border-slate-100">
                    <div className="flex items-center gap-2 text-slate-400 mb-3">
                      <Building className="w-4 h-4" />
                      <span className="text-[10px] font-black uppercase tracking-widest">Engagement</span>
                    </div>
                    <div className="space-y-1">
                      <p className="font-bold text-sm text-slate-900">Client: {clients.find(c => c.id === clientContext.clientId)?.name || "Unknown"}</p>
                      <p className="font-bold text-sm text-slate-700">FY: {manifest.financial_year}</p>
                      <p className="font-bold text-sm text-slate-700">Type: {manifest.audit_type}</p>
                    </div>
                  </div>
                  
                  <div className="bg-slate-50 p-5 rounded-2xl border border-slate-100">
                    <div className="flex items-center gap-2 text-slate-400 mb-3">
                      <FileText className="w-4 h-4" />
                      <span className="text-[10px] font-black uppercase tracking-widest">Source Data</span>
                    </div>
                    <div className="space-y-1">
                      <p className="font-bold text-sm text-slate-900 truncate">File: {manifest.source_file}</p>
                      <p className="font-bold text-sm text-slate-700">Format: {manifest.source_format}</p>
                      <p className="font-bold text-sm text-slate-700">Adapter: {manifest.adapter}</p>
                    </div>
                  </div>
                </div>

                <div className="bg-white border-2 border-green-100 p-6 rounded-2xl shadow-sm">
                  <h4 className="text-xs font-black uppercase tracking-widest text-green-600 mb-4 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4" /> Integrity Checks Passed
                  </h4>
                  <ul className="space-y-3 text-sm font-bold text-slate-700">
                    <li className="flex justify-between border-b border-slate-50 pb-2">
                      <span className="text-slate-500">Format Recognized</span>
                      <span className="text-green-600">✓ Yes</span>
                    </li>
                    <li className="flex justify-between border-b border-slate-50 pb-2">
                      <span className="text-slate-500">Detected Period</span>
                      <span className="text-slate-900">{manifest.detected_period || "Validating"}</span>
                    </li>
                    <li className="flex justify-between border-b border-slate-50 pb-2">
                      <span className="text-slate-500">Estimated Records</span>
                      <span className="text-slate-900">{manifest.record_count > 0 ? manifest.record_count.toLocaleString() : "Unknown"}</span>
                    </li>
                    <li className="flex justify-between">
                      <span className="text-slate-500">Currency Base</span>
                      <span className="text-slate-900">{manifest.detected_currency}</span>
                    </li>
                  </ul>
                </div>

                <Button 
                  className="w-full h-16 text-lg font-black tracking-[0.2em] shadow-xl rounded-[1rem] bg-green-600 hover:bg-green-700 uppercase transition-all" 
                  disabled={processing} 
                  onClick={handleStartAudit}
                >
                  {processing ? (
                    <span className="flex items-center gap-4">
                      <Loader2 className="h-6 w-6 animate-spin" /> Ingesting Data...
                    </span>
                  ) : (
                    <span className="flex items-center gap-3">
                      Start Audit Engine <ArrowRight className="w-5 h-5" />
                    </span>
                  )}
                </Button>
              </CardContent>
            </Card>
          </div>
        )}

        {step === 'map' && initData && (
          <div className="animate-in fade-in slide-in-from-bottom-10 duration-1000">
            <div className="max-w-6xl mx-auto flex items-center justify-between mb-6 px-4">
                <Button 
                  variant="ghost" 
                  className="font-black text-[11px] uppercase tracking-widest text-slate-400 hover:text-primary transition-all rounded-full"
                  onClick={() => {
                    setStep('setup');
                    setInitData(null);
                    setManifest(null);
                    setFile(null);
                  }}
                  disabled={processing}
                >
                  <ArrowLeft className="mr-2 w-4 h-4" /> Restart Engagement
                </Button>
                
                <div className="bg-white px-6 py-2 rounded-full border border-slate-100 shadow-sm flex items-center gap-3">
                  <ShieldCheck className="w-4 h-4 text-primary" />
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Heuristic Mapping Ready:
                    <span className="text-slate-900 font-bold ml-1">
                      {initData.reportId.slice(0, 8)}
                    </span>
                  </span>
                </div>
            </div>
            
            <LedgerMapper 
              reportId={initData.reportId} 
              ledgers={initData.ledgers} 
              onMappingComplete={handleMappingConfirm}
              isLoading={processing}
            />
          </div>
        )}
      </div>
    </Layout>
  );
};

export default UploadAudit;