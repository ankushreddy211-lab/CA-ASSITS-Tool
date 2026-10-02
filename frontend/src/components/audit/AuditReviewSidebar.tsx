import { useState } from "react";
import { X, ShieldAlert, Loader2, Save, CheckCircle2, AlertCircle, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface AuditReviewSidebarProps {
  violation: any;
  onClose: () => void;
  onUpdateSuccess: () => void;
}

const PRESETS = [
  "Documentary evidence verified; compliant.",
  "Clerical error in ledger posting.",
  "Non-compliant: Disallowed under IT Act.",
  "Pending clarification from assessee.",
];

const AuditReviewSidebar = ({ violation, onClose, onUpdateSuccess }: AuditReviewSidebarProps) => {
  const { toast } = useToast();
  const [remarks, setRemarks] = useState(violation.auditor_remarks || "");
  const [isSaving, setIsSaving] = useState(false);
  // NEW: Track if the auditor is flagging this as a true violation or clearing it
  const [isCompliant, setIsCompliant] = useState<boolean | null>(
    violation.verification_status === "VERIFIED_COMPLIANT" ? true : 
    violation.verification_status === "CONFIRMED_VIOLATION" ? false : null
  );

  const handleSave = async () => {
    if (isCompliant === null) {
      toast({ title: "Action Required", description: "Please mark as Compliant or Observation.", variant: "destructive" });
      return;
    }

    setIsSaving(true);
    try {
      const { error } = await supabase
        .from('audit_violations')
        .update({ 
          auditor_remarks: remarks, 
          verification_status: isCompliant ? 'VERIFIED_COMPLIANT' : 'CONFIRMED_VIOLATION',
          updated_at: new Date().toISOString(),
          // Ensure impact amount is zeroed if marked compliant
          impact_amount: isCompliant ? 0 : (violation.amount || 0)
        })
        .eq('id', violation.id);

      if (error) throw error;

      toast({ title: "Audit Trail Updated", description: "Verification status synchronized." });
      onUpdateSuccess();
      onClose();
    } catch (error: any) {
      toast({ title: "Save Failed", description: error.message, variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-sm transition-opacity">
      <div className="w-full max-w-md bg-background h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-300">
        
        {/* Sidebar Header */}
        <div className="p-6 border-b flex items-center justify-between bg-muted/30">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center">
              <ShieldAlert className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h2 className="text-lg font-black uppercase tracking-tight">Audit Review</h2>
              <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Entry ID: {violation.id?.slice(0,8)}</p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} className="rounded-full">
            <X className="w-5 h-5" />
          </Button>
        </div>

        {/* Sidebar Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-slate-50/30">
          
          <div className="space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-widest text-slate-800 border-b pb-2">Observation Summary</h3>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1 bg-white p-3 rounded-lg border border-slate-100 shadow-sm">
                <Label className="text-[9px] font-bold uppercase text-slate-500">Applicable Provision</Label>
                <p className="font-semibold text-sm text-slate-900">{violation.section_code || violation.section?.replace('SEC_', 'Section ').replace('40A3', '40A(3)').replace('40A2B', '40A(2)(b)')}</p>
              </div>
              <div className="space-y-1 bg-white p-3 rounded-lg border border-slate-100 shadow-sm">
                <Label className="text-[9px] font-bold uppercase text-slate-500">Estimated Tax Impact</Label>
                <p className="font-semibold text-sm text-red-600 font-mono">₹{(violation.tax_impact || violation.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-3">
              <Label className="text-[9px] font-bold uppercase text-slate-500 border-b pb-1 block">Facts Identified</Label>
              <div className="grid grid-cols-2 gap-y-3">
                <div>
                   <p className="text-[10px] text-slate-400 font-semibold uppercase">Counterparty</p>
                   <p className="font-medium text-sm mt-0.5">{violation.party_name || "—"}</p>
                </div>
                <div>
                   <p className="text-[10px] text-slate-400 font-semibold uppercase">Voucher Amount</p>
                   <p className="font-mono text-sm mt-0.5">₹{(violation.amount || 0).toLocaleString('en-IN')}</p>
                </div>
                {violation.voucher_date && (
                  <div>
                     <p className="text-[10px] text-slate-400 font-semibold uppercase">Transaction Date</p>
                     <p className="font-mono text-sm mt-0.5">{new Date(violation.voucher_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-')}</p>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-blue-50/50 p-4 rounded-xl border border-blue-100 space-y-2">
              <Label className="text-[9px] font-bold uppercase text-blue-600/70 border-b border-blue-100 pb-1 block">System Evaluation</Label>
              <p className="text-sm leading-relaxed text-slate-700">{violation.statutory_reasoning || violation.description || "System flagged transaction for review."}</p>
            </div>
          </div>

          {/* Decision Toggle */}
          <div className="space-y-3">
            <Label className="text-[10px] font-black uppercase text-muted-foreground">Verification Decision</Label>
            <div className="grid grid-cols-2 gap-3">
              <Button 
                variant="outline" 
                className={cn("h-20 flex-col gap-1 border-2 transition-all", isCompliant === true && "border-green-600 bg-green-50 text-green-700 hover:bg-green-50")}
                onClick={() => setIsCompliant(true)}
              >
                <CheckCircle2 className="w-5 h-5" />
                <span className="font-black text-[10px] uppercase">Compliant</span>
              </Button>
              <Button 
                variant="outline" 
                className={cn("h-20 flex-col gap-1 border-2 transition-all", isCompliant === false && "border-red-600 bg-red-50 text-red-700 hover:bg-red-50")}
                onClick={() => setIsCompliant(false)}
              >
                <AlertCircle className="w-5 h-5" />
                <span className="font-black text-[10px] uppercase">Observation</span>
              </Button>
            </div>
          </div>

          {/* Auditor Remarks */}
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <Label htmlFor="remarks" className="text-[10px] font-black uppercase text-primary">Auditor's Remarks</Label>
                <div className="flex gap-1">
                   <Zap className="w-3 h-3 text-yellow-500 fill-yellow-500" />
                   <span className="text-[9px] font-bold uppercase text-muted-foreground text-right">Quick Presets</span>
                </div>
              </div>

              {/* Preset Chips */}
              <div className="flex flex-wrap gap-2 mb-2">
                {PRESETS.map(p => (
                  <button 
                    key={p} 
                    onClick={() => setRemarks(p)}
                    className="text-[10px] bg-muted hover:bg-primary/10 px-2 py-1 rounded border font-medium transition-colors"
                  >
                    {p.split(':')[0]}
                  </button>
                ))}
              </div>

              <Textarea 
                id="remarks"
                placeholder="Detail the grounds for compliance or disallowance..."
                className="min-h-[150px] text-sm font-medium border-2 focus-visible:ring-primary"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Sidebar Footer */}
        <div className="p-6 border-t bg-muted/20 flex gap-3">
          <Button variant="outline" className="flex-1 font-bold" onClick={onClose}>
            Cancel
          </Button>
          <Button 
            className="flex-1 font-black uppercase bg-primary"
            disabled={isSaving || isCompliant === null}
            onClick={handleSave}
          >
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
            Confirm Review
          </Button>
        </div>
      </div>
    </div>
  );
};

export default AuditReviewSidebar;