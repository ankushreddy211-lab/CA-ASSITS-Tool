import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { UploadCloud, Loader2, ArrowRight, FileText, CheckCircle2 } from "lucide-react";
import { auditService } from "@/lib/audits";
import Layout from '@/components/layout/Layout';

export default function BankUpload() {
  const { reportId } = useParams<{ reportId: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [file, setFile] = useState<File | null>(null);
  const [processing, setProcessing] = useState(false);
  const [bankAccountId, setBankAccountId] = useState("00000000-0000-0000-0000-000000000000"); // Mocked for UI flow

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0];
      if (!selectedFile.name.toLowerCase().endsWith('.pdf')) {
        toast({ title: "Format Error", description: "Only PDF Bank Statements are accepted.", variant: "destructive" });
        return;
      }
      setFile(selectedFile);
    }
  };

  const handleUpload = async () => {
    if (!file || !reportId) return;
    setProcessing(true);
    try {
      await auditService.uploadBankStatement(file, reportId, bankAccountId);
      toast({ title: "Bank Worker Scheduled", description: "BVRE pipeline is processing the statement..." });
      
      // Delay navigation slightly to allow DB insertion to propagate before the frontend polls it
      setTimeout(() => {
        navigate(`/reconciliation/${reportId}`);
      }, 1500);
    } catch (err: any) {
        toast({ title: "Upload Failed", description: "Failed to schedule bank data processing.", variant: "destructive" });
        setProcessing(false);
    }
  };

  return (
    <Layout>
      <div className="container mx-auto py-12 px-4 min-h-[90vh] flex flex-col items-center">
        
        <div className="max-w-md w-full mb-16 flex items-center justify-between relative">
          <div className="absolute top-5 left-0 w-full h-[3px] bg-slate-100 z-0" />
          <div className="absolute top-5 left-0 h-[3px] bg-primary transition-all duration-700 z-0 w-full" />
          <div className="relative z-10 flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-green-500 text-white flex items-center justify-center text-sm font-black transition-all duration-500 shadow-xl">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <span className="text-[11px] font-black uppercase tracking-[0.2em] text-green-600">Ledger Mapping</span>
          </div>
          <div className="relative z-10 flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-primary text-white flex items-center justify-center text-sm font-black transition-all duration-500 shadow-xl rotate-3">
              03
            </div>
            <span className="text-[11px] font-black uppercase tracking-[0.2em] text-primary">Bank Extraction</span>
          </div>
        </div>

        <div className="max-w-2xl w-full text-center space-y-6 mb-12 animate-in fade-in slide-in-from-bottom-4 duration-700">
          <div className="inline-flex items-center gap-2 bg-blue-50 text-blue-700 px-4 py-2 rounded-full font-black text-xs uppercase tracking-widest border border-blue-200">
             Phase 3: Reconciliation
          </div>
          <h1 className="text-5xl font-black tracking-tighter text-slate-900 leading-[1.1]">
            Upload physical <br/><span className="text-primary italic">Bank Statement</span>
          </h1>
          <p className="text-lg font-bold text-slate-500 max-w-lg mx-auto leading-relaxed">
            AssistCA will now run OCR tabular extraction on the physical bank records to execute a massive Three-Way Reconciliation.
          </p>
        </div>

        <Card className="max-w-xl w-full border-2 border-slate-200 rounded-[2rem] shadow-2xl shadow-primary/5 bg-white/50 backdrop-blur-xl animate-in fade-in zoom-in-95 duration-700">
            <CardContent className="p-8">
              {!file ? (
                <div className="border-3 border-dashed border-slate-200 rounded-[2rem] p-12 text-center bg-slate-50 hover:bg-primary/[0.02] hover:border-primary/30 transition-all duration-300 group relative">
                  <input type="file" accept=".pdf" onChange={handleFileChange} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10" />
                  <div className="w-20 h-20 bg-white shadow-xl rounded-[2rem] flex items-center justify-center mx-auto mb-6 group-hover:scale-110 group-hover:-rotate-6 transition-all duration-300">
                    <FileText className="w-10 h-10 text-primary" />
                  </div>
                  <h3 className="text-xl font-black text-slate-900 mb-2">Drop Bank Statement PDF</h3>
                  <p className="text-sm font-bold text-slate-500">Supported: SBI, HDFC, ICICI Standard Formats</p>
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="flex items-center gap-4 bg-primary/5 p-4 rounded-2xl border border-primary/20">
                    <div className="w-12 h-12 bg-white rounded-xl shadow-sm flex items-center justify-center shrink-0">
                      <FileText className="w-6 h-6 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-black text-slate-900 truncate">{file.name}</p>
                      <p className="text-xs font-bold text-slate-500">{(file.size / 1024 / 1024).toFixed(2)} MB PDF Document</p>
                    </div>
                  </div>
                  <Button onClick={handleUpload} disabled={processing} className="w-full h-16 rounded-2xl text-lg font-black bg-slate-900 hover:bg-slate-800 text-white shadow-xl shadow-slate-900/20 group transition-all">
                    {processing ? (
                      <><Loader2 className="mr-3 h-5 w-5 animate-spin" /> EXECUTING RECONCILIATION...</>
                    ) : (
                      <>RUN MATCHING ENGINE <ArrowRight className="ml-3 w-5 h-5 group-hover:translate-x-2 transition-transform" /></>
                    )}
                  </Button>
                </div>
              )}
            </CardContent>
        </Card>

        <div className="mt-8 animate-in fade-in zoom-in-95 duration-1000 delay-300">
          <Button 
            variant="ghost" 
            onClick={async () => {
              try {
                await auditService.advanceWorkflow(reportId!, {
                  target_state: "GST_PENDING",
                  action_meta: {
                    module: "bank",
                    status: "skipped",
                    reason: "Skipped by User"
                  }
                });
                navigate(`/gst-upload/${reportId}`);
              } catch (e) {
                toast({ title: "Error", description: "Failed to skip module", variant: "destructive" });
              }
            }}
            className="text-slate-500 font-bold hover:text-slate-900"
          >
            Skip Bank Reconciliation & Proceed to GST <ArrowRight className="ml-2 w-4 h-4" />
          </Button>
        </div>
      </div>
    </Layout>
  );
}
