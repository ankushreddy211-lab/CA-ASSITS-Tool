import { useState, useEffect } from "react";
import Layout from "@/components/layout/Layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Upload, CheckCircle2, Loader2, ArrowRight, ArrowLeft, ShieldCheck, AlertCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { auditService, LedgerMapping, UploadInitResponse } from "@/lib/audits";
import LedgerMapper from "@/components/audit/LedgerMapper";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

const MAX_FILE_SIZE_MB = 50;

const UploadAudit = () => {
  const [file, setFile] = useState<File | null>(null);
  const [processing, setProcessing] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [step, setStep] = useState<'upload' | 'map'>('upload');
  const [initData, setInitData] = useState<UploadInitResponse | null>(null);
  const [connectionError, setConnectionError] = useState(false);

  const { toast } = useToast();
  const navigate = useNavigate();

  // Prevent accidental refresh/data loss during the mapping/analysis phase
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (step === 'map' || processing) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [step, processing]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setConnectionError(false); // Reset error on new attempt
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0];
      const isValidExt = /\.(xlsx|xls|csv)$/i.test(selectedFile.name);
      const isValidSize = selectedFile.size <= MAX_FILE_SIZE_MB * 1024 * 1024;

      if (!isValidExt) {
        toast({
          title: "Format Error",
          description: "Please upload a valid Ledger file (.xlsx, .xls, or .csv).",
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
    }
  };

  /**
   * PHASE 1: INITIAL UPLOAD & STRUCTURE EXTRACTION
   * Uses Fuzzy logic in the backend to identify headers
   */
  const handleInitialUpload = async () => {
    if (!file) return;
    setProcessing(true);
    setUploadProgress(0);
    setConnectionError(false);

    try {
      const data = await auditService.uploadLedger(
        file,
        (percent: number) => setUploadProgress(percent)
      );

      if (data && data.ledgers) {
        setInitData(data);
        setStep('map');

        toast({
          title: "Structure Extracted",
          description: `${data.ledgers.length} unique ledgers identified via Fuzzy Match.`,
        });
      } else {
        throw new Error("Backend failed to return unique ledgers.");
      }
    } catch (error: any) {
      console.error("Upload Error Details:", error);
      
      // Check if it's a connection refused error
      if (error.code === 'ERR_NETWORK' || error.message === 'Network Error') {
        setConnectionError(true);
      }

      toast({
        title: "Extraction Failed",
        description: error.response?.data?.detail || "Could not reach the Python Audit Engine. Is it running on port 8000?",
        variant: "destructive",
      });
    } finally {
      setProcessing(false);
    }
  };

  /**
   * PHASE 2: CONFIRM MAPPINGS & EXECUTE PASS-2 DEEP SCAN
   * Triggers the Heuristic Matching engine in Python
   */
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

      navigate(`/dashboard?reportId=${initData.reportId}`);
    } catch (error: any) {
      const isTimeout = error.code === 'ECONNABORTED';
      toast({
        title: isTimeout ? "Processing in Background" : "Analysis Failure",
        description: isTimeout 
          ? "Deep scan is taking longer than expected. We'll redirect you to the dashboard while it finishes."
          : "Could not apply rules to the selected mappings.",
        variant: isTimeout ? "default" : "destructive",
      });

      if (isTimeout) navigate(`/dashboard?reportId=${initData.reportId}`);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <Layout>
      <div className="container mx-auto py-12 px-4 min-h-[90vh]">
        {/* Progress Stepper UI */}
        <div className="max-w-md mx-auto mb-16 flex items-center justify-between relative">
          <div className="absolute top-5 left-0 w-full h-[3px] bg-slate-100 z-0" />
          <div 
            className="absolute top-5 left-0 h-[3px] bg-primary transition-all duration-700 z-0" 
            style={{ width: step === 'map' ? '100%' : '0%' }}
          />
          <div className="relative z-10 flex flex-col items-center gap-3">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-sm font-black transition-all duration-500 ${step === 'upload' ? 'bg-primary text-white shadow-xl rotate-3' : 'bg-green-500 text-white'}`}>
              {step === 'map' ? <CheckCircle2 className="w-6 h-6" /> : "01"}
            </div>
            <span className={`text-[11px] font-black uppercase tracking-[0.2em] ${step === 'upload' ? 'text-primary' : 'text-slate-400'}`}>Ingest</span>
          </div>
          <div className="relative z-10 flex flex-col items-center gap-3">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-sm font-black transition-all duration-500 ${step === 'map' ? 'bg-primary text-white shadow-xl rotate-3' : 'bg-slate-100 text-slate-400'}`}>
              02
            </div>
            <span className={`text-[11px] font-black uppercase tracking-[0.2em] ${step === 'map' ? 'text-primary' : 'text-slate-400'}`}>Deep Scan</span>
          </div>
        </div>

        {step === 'upload' ? (
          <div className="max-w-2xl mx-auto animate-in fade-in zoom-in-95 duration-500">
            {connectionError && (
              <Alert variant="destructive" className="mb-6 bg-red-50 border-red-200">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>Engine Offline</AlertTitle>
                <AlertDescription>
                  The React app cannot find your Python backend at <strong>http://localhost:4000</strong>. 
                  Please ensure your Python script is running.
                </AlertDescription>
              </Alert>
            )}

            <Card className="border-none shadow-[0_32px_64px_-16px_rgba(0,0,0,0.1)] rounded-[3rem] overflow-hidden">
              <CardHeader className="text-center pt-12 pb-8 bg-slate-50/50 border-b border-slate-100">
                <div className="mx-auto w-20 h-20 bg-white shadow-inner rounded-3xl flex items-center justify-center mb-6 border border-slate-100">
                  <Upload className="w-10 h-10 text-primary" />
                </div>
                <CardTitle className="text-5xl font-black tracking-tighter text-slate-900 uppercase italic leading-tight">
                  Audit <br/> <span className="text-primary not-italic">Engine</span>
                </CardTitle>
                <CardDescription className="font-bold text-slate-400 text-xs uppercase tracking-widest mt-4">
                  Relational Tax Risk Analysis
                </CardDescription>
              </CardHeader>

              <CardContent className="p-10 space-y-8">
                <div className="group relative">
                  <input
                    type="file"
                    className="absolute inset-0 opacity-0 cursor-pointer z-20"
                    onChange={handleFileChange}
                    accept=".xlsx, .xls, .csv"
                    disabled={processing}
                  />
                  <div className={`w-full flex flex-col items-center justify-center border-4 border-dashed rounded-[2.5rem] p-16 transition-all duration-500 ${file ? 'border-green-500 bg-green-50/20' : 'border-slate-100 bg-slate-50 group-hover:border-primary group-hover:bg-primary/5'}`}>
                    {file ? (
                      <div className="text-center animate-in zoom-in">
                        <div className="bg-green-500 w-16 h-16 rounded-3xl flex items-center justify-center mx-auto mb-6 text-white shadow-lg rotate-3">
                          <CheckCircle2 className="w-10 h-10" />
                        </div>
                        <p className="font-black text-slate-900 text-2xl tracking-tighter">{file.name}</p>
                        {uploadProgress > 0 && (
                          <Badge variant="outline" className="mt-4 border-green-200 text-green-600 font-black px-4 py-1 rounded-full uppercase text-[10px]">
                            {uploadProgress === 100 ? "Indexing Data..." : `Uploading ${uploadProgress}%`}
                          </Badge>
                        )}
                      </div>
                    ) : (
                      <div className="text-center group-hover:scale-105 transition-transform duration-500">
                        <p className="font-black text-slate-400 uppercase tracking-[0.2em] text-sm">Drop Ledger File</p>
                        <p className="text-xs text-slate-300 font-bold mt-2 uppercase">.XLSX, .XLS, or .CSV</p>
                      </div>
                    )}
                  </div>
                </div>

                <Button 
                  className="w-full h-20 text-xl font-black tracking-[0.2em] shadow-2xl rounded-[1.5rem] transition-all hover:translate-y-[-4px] active:translate-y-0 uppercase" 
                  disabled={!file || processing} 
                  onClick={handleInitialUpload}
                >
                  {processing ? (
                    <span className="flex items-center gap-4">
                      <Loader2 className="h-7 w-7 animate-spin text-white" /> PROCESSING...
                    </span>
                  ) : (
                    <span className="flex items-center gap-3">
                      Start Mapping <ArrowRight className="w-6 h-6" />
                    </span>
                  )}
                </Button>
              </CardContent>
            </Card>
          </div>
        ) : (
          initData && (
            <div className="animate-in fade-in slide-in-from-bottom-10 duration-1000">
              <div className="max-w-6xl mx-auto flex items-center justify-between mb-6 px-4">
                  <Button 
                    variant="ghost" 
                    className="font-black text-[11px] uppercase tracking-widest text-slate-400 hover:text-primary transition-all rounded-full"
                    onClick={() => {
                      setStep('upload');
                      setInitData(null);
                      setFile(null);
                      setUploadProgress(0);
                    }}
                    disabled={processing}
                  >
                    <ArrowLeft className="mr-2 w-4 h-4" /> Reset Upload
                  </Button>
                  
                  <div className="bg-white px-6 py-2 rounded-full border border-slate-100 shadow-sm flex items-center gap-3">
                    <ShieldCheck className="w-4 h-4 text-primary" />
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">TDS Heuristic Ready:
                      <span className="text-slate-900 font-bold">
                        {initData?.reportId ? initData.reportId.slice(0, 8) : "-"}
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
          )
        )}
      </div>
    </Layout>
  );
};

export default UploadAudit;