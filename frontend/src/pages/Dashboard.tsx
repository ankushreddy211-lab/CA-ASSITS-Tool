import { useState, useMemo, useEffect, useCallback } from "react";
import { useSearchParams, Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Upload,
  TrendingUp,
  FileText,
  AlertTriangle,
  IndianRupee,
  Loader2,
  RefreshCw,
  CheckCircle2,
  FileSpreadsheet,
  FileDown,
  ShieldCheck,
  Search,
  RotateCcw,
  Gavel,
  History,
  WifiOff,
  Scale,
  XCircle,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { auditService } from "@/lib/audits";
import { useToast } from "@/hooks/use-toast";
import Layout from "@/components/layout/Layout";

interface Violation {
  id: string;
  section: string;
  amount: number;
  tax_impact: number;
  severity: string;
  party_name?: string;
  verification_status: string;
  auditor_remarks?: string;
  salary_month?: string;
  report_id: string;
  voucher_date: string;
  statutory_reasoning?: string;
  finding_type?: string;
}

const formatCurrency = (amt: number) => {
  if (amt >= 10000000) return `₹${(amt / 10000000).toFixed(2)} Cr`;
  if (amt >= 100000) return `₹${(amt / 100000).toFixed(2)} L`;
  return `₹${amt.toLocaleString('en-IN')}`;
};

const RiskBadge = ({ level }: { level: string }) => {
  const styles: Record<string, string> = {
    critical: "bg-red-100 text-red-900 border-red-300",
    high: "bg-orange-100 text-orange-900 border-orange-200",
    medium: "bg-blue-100 text-blue-900 border-blue-200",
    low: "bg-emerald-100 text-emerald-900 border-emerald-200",
  };
  const normalizedLevel = level?.toLowerCase() || "low";
  return (
    <span className={`px-3 py-1 rounded-xl text-[9px] font-black uppercase tracking-widest border ${styles[normalizedLevel] || styles.low}`}>
      {normalizedLevel}
    </span>
  );
};

const StatCard = ({ title, value, icon: Icon, type, subtitle, loading }: any) => (
  <Card className="p-5 border-l-4 border-l-transparent hover:border-l-primary group bg-white shadow-sm hover:shadow-md transition-all">
    <div className="flex items-start justify-between">
      <div>
        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1">{title}</p>
        {loading ? (
          <div className="h-8 w-24 bg-slate-100 animate-pulse rounded-md" />
        ) : (
          <p className="text-2xl font-bold tracking-tight text-slate-900">{value}</p>
        )}
        <div className={`flex items-center gap-1 text-[10px] mt-2 font-bold uppercase ${
          type === 'positive' ? 'text-emerald-600' : type === 'negative' ? 'text-red-600' : type === 'warning' ? 'text-amber-600' : 'text-muted-foreground'
        }`}>
          {subtitle}
        </div>
      </div>
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${type === 'negative' ? 'bg-red-50 text-red-600' : 'bg-primary/10 text-primary'}`}>
        <Icon className="w-5 h-5" />
      </div>
    </div>
  </Card>
);

const Dashboard = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const reportId = searchParams.get("reportId");
  const filterSection = searchParams.get("section") || "pending";

  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [violations, setViolations] = useState<Violation[]>([]);
  const [selectedViolation, setSelectedViolation] = useState<Violation | null>(null);
  const [session, setSession] = useState<any>(null);

  const [selectedMonth, setSelectedMonth] = useState<string>("");
  const [auditorRemarks, setAuditorRemarks] = useState<string>("");
  const [stats, setStats] = useState({
    turnoverStr: "₹0",
    rawTurnover: 0,
    filename: "Detecting...",
    status: "PENDING",
    totalDisallowance: 0,
    totalPenalty: 0
  });

  const isScanning = stats.status === 'scanning' || stats.status === 'processing';

  const fetchDashboardData = useCallback(async (isManual = false) => {
    if (!reportId) { setLoading(false); return; }
    if (isManual) setIsRefreshing(true);

    try {
      const { data: { session: currentSession } } = await supabase.auth.getSession();
      setSession(currentSession);

      const [reportRes, violationRes, metricsRes] = await Promise.all([
        supabase.from('audit_reports').select('*').eq('id', reportId).maybeSingle(),
        supabase.from('audit_violations').select('*').eq('report_id', reportId).order('amount', { ascending: false }),
        supabase.from('audit_metrics').select('*').eq('report_id', reportId).maybeSingle()
      ]);

      if (reportRes.data) {
        const turnover = reportRes.data.snapshotted_turnover || reportRes.data.total_turnover || 0;

        setStats({
          turnoverStr: formatCurrency(Number(turnover)),
          rawTurnover: Number(turnover),
          filename: reportRes.data.filename,
          status: reportRes.data.status,
          totalDisallowance: metricsRes.data?.total_disallowance || 0,
          totalPenalty: metricsRes.data?.total_penalty_exposure || 0
        });
      }

      setViolations(violationRes.data || []);
    } catch (error) {
      console.error("Fetch error:", error);
      toast({ title: "Sync Error", description: "Connection to Statutory Engine lost.", variant: "destructive" });
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, [reportId, toast]);

  useEffect(() => { fetchDashboardData(); }, [fetchDashboardData]);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isScanning && isOnline) {
      interval = setInterval(() => { fetchDashboardData(); }, 3000);
    }
    return () => clearInterval(interval);
  }, [isScanning, isOnline, fetchDashboardData]);

  useEffect(() => {
    const handleStatusChange = () => setIsOnline(navigator.onLine);
    window.addEventListener('online', handleStatusChange);
    window.addEventListener('offline', handleStatusChange);
    return () => {
      window.removeEventListener('online', handleStatusChange);
      window.removeEventListener('offline', handleStatusChange);
    };
  }, []);

  const exportableViolations = useMemo(() =>
    violations.filter(v => v.verification_status !== 'ignored'),
    [violations]);

  const { filteredData, completionRate } = useMemo(() => {
    let verifiedCount = 0;
    violations.forEach(v => {
      if (v.verification_status === 'verified') verifiedCount++;
    });

    const data = violations.filter(v => {
      if (filterSection === "verified") return v.verification_status === 'verified';
      if (filterSection === "pending") {
        return v.verification_status !== 'verified' && v.verification_status !== 'ignored';
      }
      return v.section === filterSection;
    });

    return {
      filteredData: data,
      completionRate: violations.length > 0 ? Math.round((verifiedCount / violations.length) * 100) : 0,
    };
  }, [violations, filterSection]);

  const handleVerify = async (id: string) => {
    if (!isOnline) {
      toast({ title: "Offline", description: "Cannot verify items while offline." });
      return;
    }

    const originalViolations = [...violations];
    const update = {
      auditor_remarks: auditorRemarks,
      salary_month: selectedMonth,
      verification_status: 'verified'
    };

    setViolations(prev => prev.map(v => v.id === id ? { ...v, ...update } : v));
    setSelectedViolation(null);

    try {
      const { error } = await supabase.from('audit_violations').update(update).eq('id', id);
      if (error) throw error;
      toast({ title: "Audit Trail Updated", description: "Entry verified and committed." });
    } catch (e) {
      setViolations(originalViolations);
      toast({ title: "Update Failed", variant: "destructive" });
    }
  };

  const handleMarkAsFalsePositive = async (id: string) => {
    const originalViolations = [...violations];
    setViolations(prev => prev.map(v => v.id === id ? { ...v, verification_status: 'ignored' } : v));
    setSelectedViolation(null);

    try {
      const { error } = await supabase.from('audit_violations')
        .update({
          verification_status: 'ignored',
          auditor_remarks: 'Marked as False Positive by auditor'
        })
        .eq('id', id);

      if (error) throw error;
    } catch (error) {
      setViolations(originalViolations);
      toast({ title: "Error", description: "Failed to update record.", variant: "destructive" });
    }
  };

  const handleReset = () => {
    localStorage.removeItem("last_audit_id");
    navigate("/upload");
  };

  if (loading) return (
    <div className="h-screen w-full flex flex-col items-center justify-center bg-slate-50">
      <Loader2 className="w-10 h-10 animate-spin text-primary opacity-20" />
      <p className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-400 mt-4">Statutory Engine Initializing...</p>
    </div>
  );

  return (
    <Layout session={session}>
      {!isOnline && (
        <div className="bg-red-600 text-white text-[10px] font-black uppercase py-2 text-center sticky top-0 z-50 flex items-center justify-center gap-2">
          <WifiOff className="w-3 h-3" /> Offline Mode - Local view only
        </div>
      )}
      {isScanning && (
        <div className="bg-primary/10 text-primary text-[10px] font-black uppercase py-2 text-center sticky top-0 z-50 flex items-center justify-center gap-2 animate-pulse border-b border-primary/20">
          <Loader2 className="w-3 h-3 animate-spin" /> Deep scanning ledger for statutory risks...
        </div>
      )}

      <div className="py-8 bg-slate-50/50 min-h-screen">
        <div className="container mx-auto px-4 max-w-7xl">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
            <div className="space-y-1">
              <div className="flex items-center gap-3">
                <div className="bg-slate-900 p-2.5 rounded-2xl shadow-xl">
                  <ShieldCheck className="w-6 h-6 text-primary" />
                </div>
                <h1 className="text-4xl font-black uppercase tracking-tighter italic text-slate-900">Audit Desk</h1>
              </div>
              <div className="flex items-center gap-4 mt-2 pl-1">
                <p className="text-muted-foreground text-[10px] font-bold uppercase tracking-widest flex items-center gap-2">
                  <FileText className="w-3.5 h-3.5" /> {stats.filename}
                </p>
                <button onClick={handleReset} className="text-[9px] font-black text-red-500 hover:bg-red-50 px-2 py-1 rounded flex items-center">
                  <RotateCcw className="w-3 h-3 mr-1" /> RESET
                </button>
              </div>
            </div>

            <div className="flex gap-3">
              <Button variant="outline" size="sm" className="font-black text-[10px] h-11 px-5 border-2 rounded-2xl bg-white" onClick={() => fetchDashboardData(true)} disabled={isRefreshing || isScanning}>
                <RefreshCw className={`w-3.5 h-3.5 mr-2 ${isRefreshing ? 'animate-spin' : ''}`} /> REFRESH
              </Button>
              <Link to="/upload">
                <Button className="bg-primary hover:bg-primary/90 font-black uppercase text-[10px] h-11 px-8 rounded-2xl shadow-xl shadow-primary/20">
                  <Upload className="w-4 h-4 mr-2" /> NEW AUDIT
                </Button>
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-10">
            <StatCard
              title="Total Ledger Value"
              value={stats.turnoverStr}
              loading={isScanning && stats.rawTurnover === 0}
              icon={TrendingUp}
              type="positive"
              subtitle="Total Ledger Value"
            />
            <StatCard
              title="Total Findings"
              value={violations.length}
              loading={isScanning && violations.length === 0}
              icon={FileText}
              type="neutral"
              subtitle="All Structured Items"
            />
            <StatCard
              title="Risk Findings"
              value={violations.filter(v => Number(v.tax_impact || 0) > 0).length}
              loading={isScanning && violations.length === 0}
              icon={AlertTriangle}
              type="warning"
              subtitle="Active Violations"
            />
            <StatCard
              title="Tax Disallowance"
              value={formatCurrency(stats.totalDisallowance || 0)}
              icon={Scale}
              type="negative"
              subtitle="Add-back Exposure"
            />
            <StatCard
              title="Penalty Risk"
              value={formatCurrency(stats.totalPenalty || 0)}
              icon={IndianRupee}
              type="warning"
              subtitle="Potential Penalties"
            />
          </div>

          <Card className="border-none shadow-2xl shadow-slate-200/50 overflow-hidden rounded-[2rem] bg-white">
            <div className="p-8 border-b border-slate-50 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <h2 className="text-xl font-black uppercase italic flex items-center gap-2">
                <Search className="w-5 h-5 text-primary" /> Statutory Queue
              </h2>

              <div className="flex items-center gap-4">
                <div className="flex bg-slate-100 p-1.5 rounded-2xl gap-1">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="h-9 px-4 text-[10px] font-black rounded-xl hover:bg-white transition-all" 
                    onClick={() => auditService.exportReport(exportableViolations, { filename: stats.filename, rawTurnover: stats.rawTurnover, taxExposure: stats.totalDisallowance, penaltyTotal: stats.totalPenalty }, 'excel')}
                  >
                    <FileSpreadsheet className="w-4 h-4 mr-2 text-emerald-600" /> EXCEL WORKING PAPERS
                  </Button>
                  
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="h-9 px-4 text-[10px] font-black rounded-xl hover:bg-white transition-all" 
                    onClick={() => auditService.exportReport(exportableViolations, { filename: stats.filename, rawTurnover: stats.rawTurnover, taxExposure: stats.totalDisallowance, penaltyTotal: stats.totalPenalty }, 'pdf')}
                  >
                    <FileDown className="w-4 h-4 mr-2 text-red-600" /> DATA GRID PDF
                  </Button>

                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="h-9 px-4 text-[10px] font-black rounded-xl hover:bg-white transition-all bg-white/50 shadow-sm border border-slate-200/40" 
                    onClick={() => auditService.exportReport(exportableViolations, { filename: stats.filename, rawTurnover: stats.rawTurnover, taxExposure: stats.totalDisallowance, penaltyTotal: stats.totalPenalty }, 'pdf-memo')}
                  >
                    <Gavel className="w-4 h-4 mr-2 text-slate-800" /> STATUTORY MEMO PDF
                  </Button>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-50/50">
                  <TableRow className="border-none">
                    <TableHead className="text-[10px] font-black uppercase py-6 pl-10">Section / Context</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Counterparty / Ledger</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Risk Level</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-right">Amount</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-center pr-10">Tax Impact</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
  {filteredData.length > 0 ? (
    filteredData.map((item) => {
      const rawAmt = Number(item.amount || 0);
      const taxValue = item.tax_impact !== undefined && item.tax_impact !== null ? Number(item.tax_impact) : rawAmt;
      const isPenalty = item.finding_type === 'PENALTY';

      const displayImpact = (item.section === "SEC_40_A_IA" && taxValue === rawAmt) ? rawAmt * 0.30 : taxValue;

      return (
        <TableRow key={item.id} className="border-b border-slate-50 group hover:bg-slate-50/50">
          <TableCell className="py-6 pl-10">
            <div className="flex flex-col">
              <span className="font-black text-primary font-mono text-sm uppercase">{item.section}</span>
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-tighter">{item.finding_type || "Violation"}</span>
            </div>
          </TableCell>
          <TableCell>
            <div className="flex flex-col">
              <span className="font-bold text-sm text-slate-700 truncate max-w-[220px]">{item.party_name || "General Ledger Entry"}</span>
              <div className="flex items-center gap-1.5 mt-1">
                <span className="text-[10px] text-slate-400 font-mono flex items-center gap-1">
                  <History className="w-3 h-3" /> 
                  {item.voucher_date ? item.voucher_date.substring(0, 10) : "N/A"}
                </span>
                <span className="text-[9px] bg-slate-100 text-slate-500 px-1 rounded truncate max-w-[150px]">{item.statutory_reasoning}</span>
              </div>
            </div>
          </TableCell>
          <TableCell><RiskBadge level={item.severity} /></TableCell>
          <TableCell className="font-mono font-black text-sm text-right text-slate-400">
            ₹{Number(item.amount || 0).toLocaleString('en-IN')}
          </TableCell>
          <TableCell className="text-center pr-10">
            <div className="flex flex-col items-center">
              <span className={`font-mono font-black text-sm ${isPenalty ? 'text-amber-600' : 'text-red-600'}`}>
                ₹{displayImpact.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              <span className="text-[8px] font-black text-slate-400 uppercase">{isPenalty ? "PENALTY" : "ADD-BACK"}</span>
            </div>
          </TableCell>
        </TableRow>
      );
    })
  ) : (
    <TableRow>
      <TableCell colSpan={5} className="h-64 text-center opacity-40">
        <p className="font-black text-[10px] uppercase">No items found</p>
      </TableCell>
    </TableRow>
  )}
</TableBody>
              </Table>
            </div>
          </Card>
        </div>

        <Dialog open={!!selectedViolation} onOpenChange={(open) => { if (!open) setSelectedViolation(null); }}>
          <DialogContent className="sm:max-w-[600px] p-0 overflow-hidden rounded-[2rem] border-none shadow-2xl">
            <div className="bg-slate-900 p-8 text-white">
              <div className="flex items-center gap-3 mb-1">
                <div className="bg-primary/20 p-2 rounded-lg"><Gavel className="w-5 h-5 text-primary" /></div>
                <DialogTitle className="text-2xl font-black uppercase italic tracking-tighter">Audit Review</DialogTitle>
              </div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Section {selectedViolation?.section} Verification</p>
            </div>

            <div className="p-8 space-y-6 bg-white">
              {selectedViolation && (
                <>
                  <div className="bg-blue-50/80 p-4 rounded-2xl border border-blue-100 flex gap-3 items-start">
                    <ShieldCheck className="w-4 h-4 text-blue-600 mt-1" />
                    <p className="text-[12px] font-bold text-slate-700 italic leading-relaxed">
                      "{selectedViolation.statutory_reasoning || "Relational scan identified this as a potential statutory risk."}"
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-slate-50 p-5 rounded-2xl border-2 border-slate-100/50">
                      <p className="text-[9px] font-black uppercase text-slate-400 mb-1">Voucher Amount</p>
                      <p className="font-black text-2xl text-slate-900 font-mono">
                        ₹{selectedViolation.amount.toLocaleString('en-IN')}
                      </p>
                    </div>
                    <div className="bg-slate-50 p-5 rounded-2xl border-2 border-slate-100/50">
                      <p className="text-[9px] font-black uppercase text-slate-400 mb-1">Impact Amount</p>
                      <p className="font-black text-2xl text-primary font-mono">
                        ₹{Number(selectedViolation.tax_impact ?? (selectedViolation.section === "SEC_40_A_IA" ? selectedViolation.amount * 0.30 : selectedViolation.amount)).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </p>
                    </div>
                  </div>

                  {selectedViolation.section?.includes('36(1)(va)') && (
                    <div className="space-y-2">
                      <Label className="text-[10px] font-black uppercase text-slate-500 tracking-widest">Compliance Period</Label>
                      <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                        <SelectTrigger className="h-12 rounded-xl font-bold border-2"><SelectValue placeholder="Select Month" /></SelectTrigger>
                        <SelectContent className="font-bold">
                          {["April", "May", "June", "July", "August", "September", "October", "November", "December", "January", "February", "March"].map(m => (
                            <SelectItem key={m} value={m}>{m}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase text-slate-500 tracking-widest">Auditor's Remarks</Label>
                    <Textarea
                      className="min-h-[120px] rounded-2xl border-2 p-4 text-sm font-bold resize-none"
                      placeholder="Enter verification notes or reasoning for disallowance..."
                      value={auditorRemarks}
                      onChange={(e) => setAuditorRemarks(e.target.value)}
                    />
                  </div>

                  <div className="flex gap-3 pt-4">
                    <Button variant="outline" className="flex-1 font-black uppercase text-[10px] rounded-2xl h-14 border-red-200 text-red-600 hover:bg-red-50" onClick={() => handleMarkAsFalsePositive(selectedViolation.id)}>
                      <XCircle className="w-4 h-4 mr-2" /> False Positive
                    </Button>
                    <Button
                      className="flex-[2] font-black uppercase text-[10px] rounded-2xl h-14 shadow-xl shadow-primary/20"
                      onClick={() => handleVerify(selectedViolation.id)}
                      disabled={selectedViolation.verification_status === 'verified'}
                    >
                      {selectedViolation.verification_status === 'verified' ? 'Already Verified' : 'Verify & Commit'} <CheckCircle2 className="ml-2 w-4 h-4" />
                    </Button>
                  </div>
                </>
              )}
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </Layout>
  )
};

export default Dashboard;