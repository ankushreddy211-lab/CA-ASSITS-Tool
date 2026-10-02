import React, { useState } from 'react';
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { FileText, UploadCloud, Loader2, CheckCircle2 } from "lucide-react";
import { auditService } from "@/lib/audits";

interface EvidenceUploaderProps {
  isOpen: boolean;
  onClose: () => void;
  violationId?: string;
  matchId?: string;
  onUploadSuccess?: (evidenceUrl: string) => void;
}

export default function EvidenceUploader({ isOpen, onClose, violationId, matchId, onUploadSuccess }: EvidenceUploaderProps) {
  const { toast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [success, setSuccess] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
    }
  };

  const handleUpload = async () => {
    if (!file) return;
    
    setUploading(true);
    try {
      // Execute the API call to secure the evidence
      const res = await auditService.uploadEvidence(file, { violation_id: violationId, match_id: matchId });
      setSuccess(true);
      toast({
        title: "Vault Secured",
        description: "Physical evidence cryptographically bound to working paper.",
      });
      if (onUploadSuccess) {
        onUploadSuccess(res.evidence_url);
      }
      setTimeout(() => {
        setSuccess(false);
        setFile(null);
        onClose();
      }, 2000);
    } catch (error: any) {
      toast({
        title: "Vault Error",
        description: "Could not upload document to secure storage.",
        variant: "destructive"
      });
    } finally {
      setUploading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md rounded-[2rem] border-0 shadow-2xl">
        <DialogHeader className="pt-4 px-2">
          <DialogTitle className="text-2xl font-black text-slate-900 flex items-center gap-2">
            <UploadCloud className="w-6 h-6 text-primary" />
            Audit Evidence Vault
          </DialogTitle>
          <DialogDescription className="text-slate-500 font-bold">
            Upload the physical invoice, contract, or receipt to bind it directly to this transaction.
          </DialogDescription>
        </DialogHeader>
        
        <div className="p-2">
          {!success ? (
            <div className="space-y-4">
              <div className="border-2 border-dashed border-slate-200 rounded-3xl p-8 text-center bg-slate-50 hover:bg-primary/[0.02] hover:border-primary/30 transition-all duration-300 relative group">
                <input 
                  type="file" 
                  accept=".pdf,.png,.jpg,.jpeg" 
                  onChange={handleFileChange} 
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10" 
                />
                
                {!file ? (
                  <>
                    <div className="w-16 h-16 bg-white shadow-xl rounded-2xl flex items-center justify-center mx-auto mb-4 group-hover:scale-110 transition-all duration-300">
                      <FileText className="w-8 h-8 text-primary" />
                    </div>
                    <h3 className="font-black text-slate-700">Drop Document Here</h3>
                    <p className="text-xs font-bold text-slate-400 mt-1">PDF, JPG, PNG (Max 10MB)</p>
                  </>
                ) : (
                  <>
                    <div className="w-16 h-16 bg-blue-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
                      <FileText className="w-8 h-8 text-blue-600" />
                    </div>
                    <h3 className="font-black text-slate-900 truncate px-4">{file.name}</h3>
                    <p className="text-xs font-bold text-slate-500 mt-1">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                  </>
                )}
              </div>
              
              <Button 
                onClick={handleUpload} 
                disabled={!file || uploading} 
                className="w-full rounded-2xl h-14 font-black bg-slate-900 hover:bg-slate-800 shadow-xl shadow-slate-900/10 text-white"
              >
                {uploading ? (
                  <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> ENCRYPTING VAULT...</>
                ) : (
                  "SECURE TO WORKING PAPER"
                )}
              </Button>
            </div>
          ) : (
            <div className="py-12 text-center space-y-4 animate-in zoom-in duration-500">
              <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto shadow-xl shadow-green-100/50">
                <CheckCircle2 className="w-10 h-10 text-green-600" />
              </div>
              <h3 className="text-2xl font-black text-slate-900">Evidence Bound</h3>
              <p className="text-slate-500 font-bold">The PDF is now permanently linked to the Audit Report.</p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
