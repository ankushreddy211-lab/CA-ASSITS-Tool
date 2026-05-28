import React, { useState, useMemo, useEffect } from 'react';
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { 
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { 
  Search, 
  Loader2, 
  AlertCircle,
  Building2,
  CheckCircle2,
  RefreshCcw,
  ZapOff,
  ShieldAlert,
  Database,
  Lock,
  AlertTriangle,
  ArrowRight
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { auditService } from "@/lib/audits"; 

export type StatutoryCategory = 
  | 'UNMAPPED'
  | 'NONE' 
  | '43B_GST' 
  | '43B_PF_EMPLOYER' 
  | '36_1_VA_PF_EMPLOYEE' 
  | '43B_BONUS' 
  | '43B_INTEREST' 
  | 'SEC_40A_2B_RELATED'
  | 'SEC_40A_3_CASH'
  | 'SEC_269SS_LOAN'
  | 'SEC_269ST_RECEIPT'
  | 'SEC_269T_REPAYMENT'
  | 'SEC_40_A_IA_TDS_DOMESTIC' 
  | 'SEC_40_A_I_TDS_FOREIGN';

interface LedgerMapperProps {
  reportId: string;
  ledgers: string[];
  onMappingComplete: (data: any) => void;
  isLoading: boolean;
}

const LedgerMapper = ({ reportId, ledgers = [], onMappingComplete, isLoading: parentLoading }: LedgerMapperProps) => {
  const { toast } = useToast();
  
  const [mappings, setMappings] = useState<Record<string, StatutoryCategory>>({});
  const [relatedPartyTypes, setRelatedPartyTypes] = useState<Record<string, string>>({});
  const [relatedPartyExcess, setRelatedPartyExcess] = useState<Record<string, string>>({});
  const [searchTerm, setSearchTerm] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [rule6ddLedgers, setRule6ddLedgers] = useState<Record<string, boolean>>({});
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  useEffect(() => {
    const loadExisting = async () => {
      if (!reportId) return;
      try {
        const data = await auditService.getMappings(reportId);
        if (data && data.length > 0) {
          const map: Record<string, StatutoryCategory> = {};
          const rel: Record<string, string> = {};
          const exc: Record<string, string> = {};
          data.forEach((item: any) => {
            map[item.ledger_name] = item.statutory_category;
            if (item.related_party_type) rel[item.ledger_name] = item.related_party_type;
            if (item.related_party_excess !== undefined) exc[item.ledger_name] = String(item.related_party_excess);
          });
          setMappings(map);
          setRelatedPartyTypes(rel);
          setRelatedPartyExcess(exc);
        }
      } catch (err) {
        console.error("Failed to load existing mappings", err);
      }
    };
    loadExisting();
  }, [reportId]);

  const explicitDecisionsCount = useMemo(() => 
    Object.values(mappings).filter(v => v !== undefined && v !== 'NONE' && v !== 'UNMAPPED').length,
    [mappings]
  );

  const handleQuickClean = () => {
    if (isLocked) return;
    const newMappings = { ...mappings };
    ledgers.forEach(l => { if (!newMappings[l]) newMappings[l] = 'UNMAPPED'; });
    setMappings(newMappings);
    toast({ title: "Auto-Cleaned", description: "Unassigned ledgers set to 'None'" });
  };

  const handleInitialSubmitCheck = () => {
    // Related Party Validation check prior to popping the confirm window
    const missingRP = ledgers.find(name => {
      const currentKey = String(name).trim();
      return mappings[currentKey] === 'SEC_40A_2B_RELATED' && !relatedPartyTypes[currentKey];
    });
    
    if (missingRP) {
      toast({ 
        title: "Validation Error", 
        description: `Specify relationship type for ${missingRP}`, 
        variant: "destructive" 
      });
      return; 
    }

    setShowConfirmModal(true);
  };

  const submitMappings = async () => {
    setShowConfirmModal(false);
    setIsSaving(true);
    try {
      const mappingItems = ledgers.map(ledgerKey => {
        const currentKey = String(ledgerKey).trim();
        const rawCategory = mappings[currentKey] || 'UNMAPPED';
        let type = "UNMAPPED";
        let isCapital = false;

        const categoryMap: Record<string, string> = {
          'SEC_40_A_IA_TDS_DOMESTIC': 'SEC_40_A_IA',
          'SEC_40A_3_CASH': 'SEC_40A3',
          'SEC_269ST_RECEIPT': 'SEC_269ST',
          'SEC_269SS_LOAN': 'SEC_269SS',
          'SEC_269T_REPAYMENT': 'SEC_269T',
          '36_1_VA_PF_EMPLOYEE': 'SEC_36_1_VA',
          'SEC_40A_2B_RELATED': 'SEC_40A2B'
        };

        const normalizedCategory = categoryMap[rawCategory] || rawCategory;

        if (normalizedCategory === 'SEC_40A3' || normalizedCategory === 'SEC_40_A_IA') {
          type = "EXPENSE";
        } else if (['SEC_269SS', 'SEC_269T'].includes(normalizedCategory)) {
          type = "LIABILITY";
          isCapital = true;
        } else if (normalizedCategory === 'SEC_269ST') {
          type = "REVENUE";
        } else if (normalizedCategory === 'SEC_36_1_VA') {
          type = "EMPLOYEE_BENEFIT_LIABILITY";
        }

        return {
          ledger_name: currentKey,
          statutory_category: normalizedCategory,
          ledger_type: type,
          is_capital_item: isCapital,
          is_6dd_exempt: !!rule6ddLedgers[currentKey], 
          is_related_party: normalizedCategory === 'SEC_40A2B',
          related_party_type: relatedPartyTypes[currentKey] || null,
          is_43b_item: normalizedCategory.includes('43B'),
          msme_category: 'NONE',
          related_party_excess: parseFloat(relatedPartyExcess[currentKey] || "0.0")
        };
      });

      await auditService.confirmMappings(reportId, mappingItems);
      
      setIsLocked(true); 
      onMappingComplete(mappingItems);
      
      toast({ 
        title: "Analysis Complete", 
        description: "Audit working papers frozen. Results calculated." 
      });
    } catch (err: any) {
      const errorMsg = err.response?.data?.detail?.[0]?.msg || err.message || "Submission Failed";
      toast({ title: "Submission Failed", description: errorMsg, variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  const filteredLedgers = useMemo(() => 
    ledgers.filter(l => l.toLowerCase().includes(searchTerm.toLowerCase())),
    [ledgers, searchTerm]
  );

  return (
    <div className={`max-w-6xl mx-auto space-y-8 py-10 px-4 animate-in fade-in duration-700 ${isLocked ? 'pointer-events-none' : ''}`}>
      {/* HEADER SECTION */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-slate-100 pb-8">
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.2em] text-[10px]">
            <Database className="w-3.5 h-3.5" />
            Phase 2: Statutory Data Structuring
          </div>
          <h2 className="text-5xl font-black uppercase tracking-tighter italic text-slate-900 leading-none">
            Audit <span className="text-primary">Logic</span>
          </h2>
          {isLocked && (
            <div className="flex items-center gap-2 text-red-600 font-bold text-[10px] uppercase bg-red-50 px-3 py-1 rounded-lg w-fit">
              <Lock className="w-3 h-3" /> Working Papers Frozen
            </div>
          )}
          {!isLocked && (
            <div className="flex items-center gap-3">
              <Button onClick={handleQuickClean} variant="outline" className="h-10 rounded-xl text-[10px] font-black uppercase tracking-widest border-2 hover:bg-slate-50 transition-all">
                  <ZapOff className="w-3.5 h-3.5 mr-2 text-amber-500" /> Mark Rest as None
              </Button>
              <Button onClick={() => { setMappings({}); setRelatedPartyTypes({}); setRelatedPartyExcess({}); }} variant="ghost" className="h-10 rounded-xl text-slate-400 text-[10px] font-black uppercase tracking-widest hover:text-red-600">
                  <RefreshCcw className="w-3.5 h-3.5 mr-2" /> Reset
              </Button>
            </div>
          )}
        </div>

        {!isLocked && (
          <div className="relative w-full md:w-96 group">
            <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-focus-within:text-primary transition-colors" />
            <input 
              type="text" 
              placeholder="Search accounts..." 
              className="w-full pl-14 pr-6 py-5 bg-slate-50 border-2 border-transparent rounded-[2rem] text-sm font-bold focus:bg-white focus:border-primary/20 outline-none shadow-sm transition-all"
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        )}
      </div>

      {/* STATS HUD */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-slate-900 rounded-[2rem] p-8 text-white relative overflow-hidden group">
            <div className="relative z-10">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1">Categorization Progress</p>
                <p className="text-4xl font-black italic tracking-tighter">
                    {explicitDecisionsCount} <span className="text-slate-600">/ {ledgers.length}</span>
                </p>
                <div className="mt-4 w-full bg-white/10 h-1.5 rounded-full overflow-hidden">
                  <div className="bg-primary h-full transition-all duration-1000" style={{ width: `${(explicitDecisionsCount / (ledgers.length || 1)) * 100}%` }} />
                </div>
            </div>
            <CheckCircle2 className="absolute -right-4 -bottom-4 w-24 h-24 text-white/5" />
        </div>
        
        <div className="bg-white rounded-[2rem] p-8 border-2 border-slate-100 flex items-center justify-between col-span-2">
            <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">Active Risk Modules</p>
                <div className="flex flex-wrap gap-2 mt-2">
                  {['TDS (40a)', 'Cash (40A/3)', '43B', 'Cl. 23 Related'].map(tag => (
                    <span key={tag} className="px-3 py-1 bg-slate-50 border border-slate-200 rounded-lg text-[10px] font-black uppercase text-slate-600">{tag}</span>
                  ))}
                </div>
            </div>
            <div className="text-right">
              <ShieldAlert className="w-10 h-10 text-orange-500 mb-2 ml-auto" />
              <p className="text-[10px] font-black text-slate-400 uppercase">Analysis Engine Ready</p>
            </div>
        </div>
      </div>

      {/* MAPPING INTERFACE */}
      <div className={`grid gap-4 ${isLocked ? 'opacity-70' : ''}`}>
        {filteredLedgers.length > 0 ? filteredLedgers.map((ledger) => {
          const currentCat = mappings[ledger] || 'UNMAPPED';
          const isCritical = ['SEC_269SS_LOAN', 'SEC_269ST_RECEIPT', 'SEC_269T_REPAYMENT'].includes(currentCat);
          
          return (
            <Card key={ledger} className={`transition-all border-2 rounded-[2rem] shadow-sm hover:shadow-md ${currentCat !== 'UNMAPPED' ? 'border-primary/20 bg-primary/[0.01]' : 'border-slate-100'}`}>
              <CardContent className="p-6 flex flex-col xl:flex-row xl:items-center justify-between gap-8">
                <div className="flex-1 space-y-2">
                  <div className="flex items-center gap-3">
                    <h3 className="font-black text-slate-900 text-xl tracking-tight leading-none">{ledger}</h3>
                    {isCritical && (
                        <span className="text-[9px] bg-red-50 text-red-600 px-2.5 py-1 rounded-full font-black uppercase flex items-center gap-1 border border-red-100">
                            <AlertCircle className="w-3 h-3" /> Penalty Risk
                        </span>
                    )}
                  </div>
                  
                  {currentCat === 'SEC_40A_3_CASH' && (
                  <div className="flex items-center gap-2 px-4 py-2 bg-green-50 rounded-xl border border-green-100 w-fit">
                    <input type="checkbox" className="w-4 h-4 accent-green-600 cursor-pointer" disabled={isLocked} checked={!!rule6ddLedgers[ledger]} onChange={(e) => setRule6ddLedgers(prev => ({ ...prev, [ledger]: e.target.checked }))}/>
                    <span className="text-[10px] font-black text-green-700 uppercase">Apply Rule 6DD Shield</span>
                  </div>
                  )}

                  <div className="flex items-center gap-2 text-[10px] text-slate-400 font-bold uppercase tracking-[0.15em]">
                    <Building2 className="w-3.5 h-3.5" /> General Ledger Account
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <div className="space-y-2">
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Statutory Categorization</label>
                    <Select value={currentCat} onValueChange={(val) => setMappings(prev => ({...prev, [ledger]: val as StatutoryCategory}))} disabled={isLocked}>
                      <SelectTrigger className={`w-[360px] font-bold text-sm h-14 rounded-2xl border-2 bg-white transition-all ${currentCat !== 'UNMAPPED' ? 'border-primary/40' : 'border-slate-200'}`}>
                        <SelectValue placeholder="Assign Audit Rule..." />
                      </SelectTrigger>
                      <SelectContent className="font-bold rounded-2xl p-2">
                        <SelectItem value="UNMAPPED" className="rounded-xl py-3">General (No Special Rule)</SelectItem>
                        <SelectItem value="43B_GST" className="rounded-xl py-3">GST Payments (43B)</SelectItem>
                        <SelectItem value="36_1_VA_PF_EMPLOYEE" className="rounded-xl py-3">PF Employee Share (36(1)(va))</SelectItem>
                        <SelectItem value="SEC_40A_3_CASH" className="rounded-xl py-3">Cash Expense &gt; 10k (40A(3))</SelectItem>
                        <SelectItem value="SEC_40_A_IA_TDS_DOMESTIC" className="rounded-xl py-3">TDS Default - Domestic (40(a)(ia))</SelectItem>
                        <SelectItem value="SEC_40A_2B_RELATED" className="rounded-xl py-3 text-orange-600">Related Party (40A(2)(b))</SelectItem>
                        <SelectItem value="SEC_269ST_RECEIPT" className="rounded-xl py-3">Cash Receipt ≥ 2 Lakhs (269ST)</SelectItem>
                        <SelectItem value="SEC_269SS_LOAN" className="rounded-xl py-3">Cash Loan Taken (269SS)</SelectItem>
                        <SelectItem value="SEC_269T_REPAYMENT" className="rounded-xl py-3">Cash Loan Repaid (269T)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {currentCat === 'SEC_40A_2B_RELATED' && (
                    <div className="flex items-center gap-4 animate-in slide-in-from-right-4 duration-500">
                      <div className="space-y-2">
                        <label className="text-[9px] font-black text-orange-600 uppercase tracking-widest ml-1">Relationship Type</label>
                        <Select value={relatedPartyTypes[ledger] || ""} onValueChange={(val) => setRelatedPartyTypes({...relatedPartyTypes, [String(ledger).trim()]: val})} disabled={isLocked}>
                          <SelectTrigger className="w-[160px] font-bold text-sm h-14 rounded-2xl border-2 border-orange-200 bg-orange-50/30">
                            <SelectValue placeholder="Identify..." />
                          </SelectTrigger>
                          <SelectContent className="font-bold rounded-xl shadow-xl">
                            <SelectItem value="DIRECTOR">Director</SelectItem>
                            <SelectItem value="RELATIVE">Relative</SelectItem>
                            <SelectItem value="ASSOCIATE">Associate Concern</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-2">
                        <label className="text-[9px] font-black text-orange-600 uppercase tracking-widest ml-1">Disallowed Excess (₹)</label>
                        <input
                          type="number"
                          placeholder="0.00"
                          disabled={isLocked}
                          value={relatedPartyExcess[String(ledger).trim()] || ""}
                          onChange={(e) => setRelatedPartyExcess({ ...relatedPartyExcess, [String(ledger).trim()]: e.target.value })}
                          className="w-[160px] font-bold text-sm h-14 px-4 border-2 border-orange-200 bg-orange-50/30 rounded-2xl outline-none focus:border-orange-400 transition-colors"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        }) : (
          <div className="h-64 flex flex-col items-center justify-center bg-slate-50 rounded-[2rem] border-2 border-dashed border-slate-200">
             <Search className="w-12 h-12 text-slate-200 mb-4" />
             <p className="text-slate-400 font-bold uppercase text-xs">No accounts match search criteria</p>
          </div>
        )}
      </div>

      {/* FOOTER INTERACTION LAYER */}
      <div className="sticky bottom-8 p-8 bg-slate-900 shadow-[0_20px_50px_rgba(0,0,0,0.3)] rounded-[2.5rem] flex flex-col md:flex-row items-center justify-between gap-6 z-50 border border-white/5">
        <div className="flex items-center gap-6">
          <div className="h-16 w-16 rounded-[1.25rem] bg-primary flex flex-col items-center justify-center text-white shadow-lg shadow-primary/20">
            {isLocked ? <Lock className="w-6 h-6" /> : <CheckCircle2 className="w-6 h-6" />}
          </div>
          <div className="space-y-1">
            <p className="text-white font-black uppercase tracking-[0.15em] text-sm italic">Engine Ready</p>
            <p className="text-slate-500 text-[10px] font-bold uppercase tracking-wider">Statutory rules are governed by Section 44AB compliance engine.</p>
          </div>
        </div>

        <Button 
          size="lg" 
          onClick={handleInitialSubmitCheck} 
          disabled={parentLoading || isSaving || isLocked}
          className="flex-1 md:w-72 font-black uppercase tracking-[0.2em] px-10 h-16 rounded-2xl bg-white text-slate-900 hover:bg-primary hover:text-white transition-all shadow-2xl group disabled:bg-slate-800 disabled:text-slate-600"
        >
          {isSaving ? <Loader2 className="animate-spin w-5 h-5" /> : isLocked ? "Locked" : "Confirm & Analyze"}
        </Button>
      </div>

      {/* STATUTORY FREEZE CONFIRMATION DIALOG */}
      <Dialog open={showConfirmModal} onOpenChange={setShowConfirmModal}>
        <DialogContent className="sm:max-w-[480px] p-0 overflow-hidden rounded-[2.5rem] border-none bg-white shadow-2xl">
          <div className="bg-amber-500 p-8 text-slate-950 flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-slate-950/10 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 text-slate-950" />
            </div>
            <div>
              <DialogTitle className="text-2xl font-black uppercase tracking-tighter italic leading-none mb-1">
                Freeze Papers?
              </DialogTitle>
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-800 leading-none">
                Confirming will lock your mappings and trigger the compliance analysis engine.
              </p>
            </div>
          </div>

          <div className="p-8 space-y-6">
            <DialogDescription className="text-sm font-medium text-slate-500 leading-relaxed">
              Confirming these ledger mappings will permanently <span className="font-black text-slate-900">freeze your tax audit working papers</span> for report ID <span className="font-mono font-bold text-primary">{reportId?.substring(0, 8)}...</span>. This structure will be permanently written into the compliance analyzer pipeline.
            </DialogDescription>

            <div className="bg-slate-50 p-4 border border-slate-100 rounded-2xl space-y-2">
              <div className="flex justify-between items-center text-[10px] font-bold uppercase text-slate-500">
                <span>Accounts Configured</span>
                <span className="font-mono font-black text-slate-900">{explicitDecisionsCount} / {ledgers.length}</span>
              </div>
              <div className="w-full bg-slate-200 h-1 rounded-full overflow-hidden">
                <div className="bg-amber-500 h-full" style={{ width: `${(explicitDecisionsCount / (ledgers.length || 1)) * 100}%` }} />
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <Button 
                variant="outline" 
                className="flex-1 font-black uppercase tracking-wider text-[10px] h-14 rounded-2xl border-2 border-slate-200 hover:bg-slate-50" 
                onClick={() => setShowConfirmModal(false)}
              >
                Cancel
              </Button>
              <Button 
                className="flex-[2] bg-slate-900 text-white hover:bg-primary font-black uppercase tracking-widest text-[10px] h-14 rounded-2xl shadow-xl transition-all group" 
                onClick={submitMappings}
              >
                Proceed <ArrowRight className="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform" />
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <p className="text-center text-[9px] font-black text-slate-300 uppercase tracking-[0.3em] pb-10">
        Professional Statutory Audit Layer • v2.6
      </p>
    </div>
  );
};

export default LedgerMapper;