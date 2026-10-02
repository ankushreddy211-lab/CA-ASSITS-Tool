import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import Layout from "@/components/layout/Layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Upload, CheckCircle2, Loader2, ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { auditService } from "@/lib/audits";

const MAX_FILE_SIZE_MB = 10;

const GSTRUpload = () => {
  const { reportId } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  
  const [file, setFile] = useState<File | null>(null);
  const [processing, setProcessing] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0];
      const isValidExt = /\.(json)$/i.test(selectedFile.name);
      const isValidSize = selectedFile.size <= MAX_FILE_SIZE_MB * 1024 * 1024;

      if (!isValidExt) {
        toast({
          title: "Format Error",
          description: "Please upload a valid GSTR-3B JSON file.",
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
    }
  };

  const handleUpload = async () => {
    if (!file || !reportId) return;
    setProcessing(true);

    const formData = new FormData();
    formData.append("file", file);

    try {
      // Get the token from supabase session
      const { data: { session } } = await import("@/lib/supabase").then(m => m.supabase.auth.getSession());
      
      const response = await fetch(`http://localhost:8000/reconciliation/gst/upload?report_id=${reportId}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session?.access_token}`
        },
        body: formData
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || "Failed to process GSTR-3B JSON");
      }

      const result = await response.json();
      
      toast({
        title: "Reconciliation Complete",
        description: "GSTR-3B matched against Tally Sales.",
      });

      // Pass the result via react-router state
      navigate(`/gst-reconciliation/${reportId}`, { state: { reconResult: result } });

    } catch (error: any) {
      console.error(error);
      toast({
        title: "Upload Failed",
        description: error.message || "An unexpected error occurred.",
        variant: "destructive",
      });
    } finally {
      setProcessing(false);
    }
  };

  return (
    <Layout>
      <div className="container mx-auto py-12 px-4 min-h-[80vh]">
        
        {/* Progress Stepper UI Snippet for Context */}
        <div className="max-w-md mx-auto mb-16 flex items-center justify-between relative">
          <div className="absolute top-5 left-0 w-full h-[3px] bg-slate-100 z-0" />
          <div className="absolute top-5 left-0 h-[3px] bg-primary transition-all duration-700 z-0" style={{ width: '100%' }} />
          <div className="relative z-10 flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-2xl flex items-center justify-center text-sm font-black bg-green-500 text-white shadow-xl">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <span className="text-[11px] font-black uppercase tracking-[0.2em] text-primary">Rules</span>
          </div>
          <div className="relative z-10 flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-2xl flex items-center justify-center text-sm font-black bg-primary text-white shadow-xl rotate-3">
              04
            </div>
            <span className="text-[11px] font-black uppercase tracking-[0.2em] text-primary">GST Recon</span>
          </div>
        </div>

        <div className="max-w-2xl mx-auto animate-in fade-in zoom-in-95 duration-500">
          <Card className="border-none shadow-[0_32px_64px_-16px_rgba(0,0,0,0.1)] rounded-[3rem] overflow-hidden">
            <CardHeader className="text-center pt-12 pb-8 bg-slate-50/50 border-b border-slate-100">
              <div className="mx-auto w-20 h-20 bg-white shadow-inner rounded-3xl flex items-center justify-center mb-6 border border-slate-100">
                <Upload className="w-10 h-10 text-primary" />
              </div>
              <CardTitle className="text-5xl font-black tracking-tighter text-slate-900 uppercase italic leading-tight">
                GSTR-3B <br/> <span className="text-primary not-italic">Upload</span>
              </CardTitle>
              <CardDescription className="font-bold text-slate-400 text-xs uppercase tracking-widest mt-4">
                Clause 44 Turnover Reconciliation
              </CardDescription>
            </CardHeader>

            <CardContent className="p-10 space-y-8">
              <div className="group relative">
                <input
                  type="file"
                  className="absolute inset-0 opacity-0 cursor-pointer z-20"
                  onChange={handleFileChange}
                  accept=".json"
                  disabled={processing}
                />
                <div className={`w-full flex flex-col items-center justify-center border-4 border-dashed rounded-[2.5rem] p-16 transition-all duration-500 ${file ? 'border-green-500 bg-green-50/20' : 'border-slate-100 bg-slate-50 group-hover:border-primary group-hover:bg-primary/5'}`}>
                  {file ? (
                    <div className="text-center animate-in zoom-in">
                      <div className="bg-green-500 w-16 h-16 rounded-3xl flex items-center justify-center mx-auto mb-6 text-white shadow-lg rotate-3">
                        <CheckCircle2 className="w-10 h-10" />
                      </div>
                      <p className="font-black text-slate-900 text-2xl tracking-tighter">{file.name}</p>
                      <Badge variant="outline" className="mt-4 border-green-200 text-green-600 font-black px-4 py-1 rounded-full uppercase text-[10px]">
                        Ready to Process
                      </Badge>
                    </div>
                  ) : (
                    <div className="text-center group-hover:scale-105 transition-transform duration-500">
                      <p className="font-black text-slate-400 uppercase tracking-[0.2em] text-sm">Drop GSTR-3B JSON</p>
                      <p className="text-xs text-slate-300 font-bold mt-2 uppercase">.JSON downloaded from portal</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-4">
                <Button 
                  className="w-full h-16 text-lg font-black tracking-[0.2em] shadow-xl rounded-3xl transition-all hover:translate-y-[-2px] uppercase" 
                  disabled={!file || processing} 
                  onClick={handleUpload}
                >
                  {processing ? (
                    <span className="flex items-center gap-3">
                      <Loader2 className="h-6 w-6 animate-spin text-white" /> RECONCILING...
                    </span>
                  ) : (
                    <span className="flex items-center gap-2">
                      Run Recon <ArrowRight className="w-5 h-5" />
                    </span>
                  )}
                </Button>
                
                <div className="mt-4 flex justify-center">
                  <Button 
                    variant="ghost" 
                    onClick={async () => {
                      try {
                        await auditService.advanceWorkflow(reportId!, {
                          target_state: "AUDIT_COMPLETED",
                          action_meta: {
                            module: "gst",
                            status: "skipped",
                            reason: "Skipped by User"
                          }
                        });
                        navigate(`/results/${reportId}`);
                      } catch (e) {
                        console.error(e);
                      }
                    }}
                    className="text-slate-500 font-bold hover:text-slate-900"
                  >
                    Skip GST Reconciliation & View Final Audit Results <ArrowRight className="ml-2 w-4 h-4" />
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </Layout>
  );
};

export default GSTRUpload;
