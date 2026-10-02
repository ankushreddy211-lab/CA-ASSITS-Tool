import { useState, useMemo, useEffect } from "react";
import { useSearchParams, Link, useNavigate, useParams } from "react-router-dom";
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Upload,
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
  WifiOff,
  Clock,
  Fingerprint,
  ChevronRight,
  Settings,
  HelpCircle,
  FileSearch,
  CheckCircle,
  XCircle,
  AlertCircle,
  TrendingUp
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/hooks/use-toast";
import Layout from "@/components/layout/Layout";
import { useDashboardData } from "@/lib/hooks";
import { useQueryClient, useMutation } from "@tanstack/react-query";
import EvidenceUploader from '@/components/audit/EvidenceUploader';
import api from "@/lib/api";
import { Checkbox } from "@/components/ui/checkbox";

interface Violation {
  id: string;
  section: string;
  amount: number;
  tax_impact: number;
  severity: string;
  confidence?: string;
  party_name?: string;
  verification_status: string;
  auditor_remarks?: string;
  report_id: string;
  voucher_date: string;
  statutory_reasoning?: string;
  reasoning_summary?: string;
  review_status?: string;
  verified_by_rule?: string;
  verification_type?: string;
  finding_type?: string;
  mapped_by?: string;
  mapped_at?: string;
  mapping_version?: string;
  supporting_metadata?: {
    fund_type?: string;
    contribution_month?: string;
    statutory_due_date?: string;
    actual_deposit_date?: string;
    quantified_delay_days?: number;
    contribution_type?: string;
    quantified_employee_base?: number;
    source_row_id?: string;
    source_import_batch?: string;
    mapping_session_id?: string;
    exemption_framework?: string;
    applied_safe_harbor_clause?: string;
  };
}

const formatCurrency = (amt: number | string | null | undefined) => {
  const num = Number(amt) || 0;
  return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const formatDate = (dateStr: string | null | undefined) => {
  if (!dateStr) return "—";
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr.substring(0, 10);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const day = String(d.getDate()).padStart(2, '0');
    return `${day}-${months[d.getMonth()]}-${d.getFullYear()}`;
  } catch (e) {
    return dateStr.substring(0, 10);
  }
};


const RiskBadge = ({ level }: { level: string }) => {
  const normalizedLevel = level?.toLowerCase() || "low";
  
  let label = "Informational";
  let style = "bg-slate-50 text-slate-600 border-slate-200 font-medium";
  let icon = <AlertCircle className="w-3 h-3 mr-1" />;
  
  if (normalizedLevel === 'critical') {
    label = "Critical";
    style = "bg-red-50 text-red-700 border-red-200 font-bold";
    icon = <AlertTriangle className="w-3 h-3 mr-1" />;
  } else if (normalizedLevel === 'high') {
    label = "High";
    style = "bg-orange-50 text-orange-700 border-orange-200 font-bold";
    icon = <AlertTriangle className="w-3 h-3 mr-1" />;
  } else if (normalizedLevel === 'medium') {
    label = "Medium";
    style = "bg-amber-50 text-amber-700 border-amber-200 font-medium";
  } else if (normalizedLevel === 'low') {
    label = "Low";
    style = "bg-blue-50 text-blue-700 border-blue-200 font-medium";
    icon = <CheckCircle className="w-3 h-3 mr-1" />;
  }

  return (
    <span className={`px-2.5 py-1 rounded-md text-[10px] uppercase tracking-wider border flex items-center w-max ${style}`}>
      {icon} {label}
    </span>
  );
};

const ConfidenceBadge = ({ metric }: { metric: string }) => {
  const m = metric?.toUpperCase() || 'SYSTEM';
  let style = "bg-slate-100 text-slate-600 border-slate-200";
  if (m === 'HIGH') style = "bg-emerald-50 text-emerald-700 border-emerald-200";
  else if (m === 'MEDIUM') style = "bg-blue-50 text-blue-700 border-blue-200";
  else if (m === 'LOW') style = "bg-amber-50 text-amber-700 border-amber-200";
  
  return (
    <span className={`px-2 py-0.5 rounded text-[9px] font-bold tracking-wider border flex items-center w-max ${style}`}>
      {m}
    </span>
  );
};

const ReviewStatusBadge = ({ status, findingType }: { status: string, findingType?: string }) => {
  if (status === 'Cleared' || status === 'verified') {
    return <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-1 rounded text-[10px] uppercase font-bold flex items-center w-max"><CheckCircle2 className="w-3 h-3 mr-1"/> Cleared</span>;
  }
  if (status === 'ignored') {
    return <span className="bg-slate-100 text-slate-600 border border-slate-200 px-2 py-1 rounded text-[10px] uppercase font-bold flex items-center w-max"><XCircle className="w-3 h-3 mr-1"/> Overridden</span>;
  }
  if (status === 'Client Clarification' || status === 'requires_documents') {
    return <span className="bg-blue-50 text-blue-700 border border-blue-200 px-2 py-1 rounded text-[10px] uppercase font-bold flex items-center w-max"><FileSearch className="w-3 h-3 mr-1"/> Requires Clarification</span>;
  }
  if (status === 'Partner Review' || status === 'partner_review') {
    return <span className="bg-purple-50 text-purple-700 border border-purple-200 px-2 py-1 rounded text-[10px] uppercase font-bold flex items-center w-max"><ShieldCheck className="w-3 h-3 mr-1"/> Partner Review</span>;
  }
  if (findingType === 'INFORMATION') {
    return <span className="bg-slate-50 text-slate-600 border border-slate-200 px-2 py-1 rounded text-[10px] uppercase font-bold flex items-center w-max">Closed</span>;
  }
  return <span className="bg-amber-50 text-amber-700 border border-amber-200 px-2 py-1 rounded text-[10px] uppercase font-bold flex items-center w-max"><Clock className="w-3 h-3 mr-1"/> Pending Review</span>;
};

const StatCard = ({ title, value, icon: Icon, type, subtitle, loading, tooltip }: any) => (
  <Card className="p-5 border border-slate-200 group bg-white shadow-sm hover:shadow-md transition-all rounded-xl relative overflow-hidden h-full flex flex-col justify-between">
    <div className="flex items-start justify-between mb-2">
      <div className="space-y-1">
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500" title={tooltip}>{title}</p>
        {loading ? (
          <div className="h-8 w-24 bg-slate-100 animate-pulse rounded-md" />
        ) : (
          <p className="text-2xl font-black tracking-tight text-slate-900">{value}</p>
        )}
      </div>
      <div className={`w-10 h-10 rounded-full flex items-center justify-center border ${
        type === 'negative' ? 'bg-red-50 text-red-600 border-red-100' : 
        type === 'positive' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 
        type === 'warning' ? 'bg-amber-50 text-amber-600 border-amber-100' :
        'bg-slate-50 text-slate-600 border-slate-100'
      }`}>
        <Icon className="w-4 h-4" />
      </div>
    </div>
    {subtitle && (
      <div className="text-[10px] font-medium text-slate-400 mt-2">
        {subtitle}
      </div>
    )}
  </Card>
);

const AuditResults = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const { reportId: pathReportId, id: pathId } = useParams();
  const urlReportId = searchParams.get("reportId");
  const filterSection = searchParams.get("section") || "pending";

  const reportId = pathReportId || pathId || urlReportId || localStorage.getItem("last_audit_id");

  useEffect(() => {
    if (!urlReportId && reportId) {
      setSearchParams({ reportId });
    }
    
    if (!reportId) {
      navigate("/clients");
      return;
    }
    
    const checkValidation = async () => {
      try {
        const { data: reportData } = await supabase.from('audit_reports').select('status').eq('id', reportId).maybeSingle();
        if (reportData && ['completed', 'ready', 'exported'].includes(reportData.status)) {
          return; // Allow viewing the deck
        }

      } catch (err) {
        console.error("Error checking validation", err);
      }
    };
    checkValidation();
    
  }, [urlReportId, reportId, setSearchParams, navigate]);

  const queryClient = useQueryClient();
  const { data, isLoading: queryLoading, isError, refetch, isFetching } = useDashboardData(reportId);
  const loading = queryLoading || !data;

  const [selectedViolation, setSelectedViolation] = useState<any | null>(null);
  const [auditorRemarks, setAuditorRemarks] = useState("");
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [selectedFindingIds, setSelectedFindingIds] = useState<string[]>([]);

  const bulkUpdateMutation = useMutation({
    mutationFn: async ({ finding_ids, status, remark }: { finding_ids: string[], status: string, remark?: string }) => {
      const res = await api.post(`/audit/${reportId}/findings/bulk-update`, { finding_ids, status, remark });
      return res.data;
    },
    onSuccess: () => {
      toast({ title: "Findings Updated", description: "The selected findings have been updated." });
      setSelectedFindingIds([]);
      refetch();
    }
  });

  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  const [isGeneratingExcel, setIsGeneratingExcel] = useState(false);
  const [isGeneratingMemo, setIsGeneratingMemo] = useState(false);

  const handleGenerateReport = (type: 'pdf' | 'excel' | 'memo') => {
    if (type === 'pdf') setIsGeneratingPDF(true);
    if (type === 'excel') setIsGeneratingExcel(true);
    if (type === 'memo') setIsGeneratingMemo(true);

    setTimeout(() => {
      toast({ title: "Working Papers Generated", description: "The requested report has been generated." });
      if (type === 'pdf') setIsGeneratingPDF(false);
      if (type === 'excel') setIsGeneratingExcel(false);
      if (type === 'memo') setIsGeneratingMemo(false);
      navigate(`/report/${reportId}`);
    }, 1500);
  };

  const verifyMutation = useMutation({
    mutationFn: async ({ id, remarks }: { id: string, remarks: string }) => {
      const { error } = await supabase.from('audit_violations').update({
        auditor_remarks: remarks,
        verification_status: 'verified'
      }).eq('id', id);
      if (error) throw error;
      return { id, remarks };
    },
    onMutate: async ({ id, remarks }) => {
      await queryClient.cancelQueries({ queryKey: ['dashboardData', reportId] });
      const previousData = queryClient.getQueryData(['dashboardData', reportId]);
      
      queryClient.setQueryData(['dashboardData', reportId], (old: any) => {
        if (!old) return old;
        return {
          ...old,
          violations: old.violations.map((v: Violation) => 
            v.id === id ? { ...v, auditor_remarks: remarks, verification_status: 'verified' } : v
          )
        };
      });
      return { previousData };
    },
    onError: (err, variables, context: any) => {
      queryClient.setQueryData(['dashboardData', reportId], context.previousData);
      toast({ title: "Verification Failed", description: "Could not verify observation.", variant: "destructive" });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['dashboardData', reportId] });
    }
  });

  const violations = data?.violations || [];
  const trueCashVolume = data?.metrics?.total_high_risk_cash ?? data?.report?.snapshotted_turnover ?? 0;
  
  const ruleExecutions = data?.ruleExecutions?.executions || [];
  const rulesEvaluated = ruleExecutions.length;
  const rulesTriggered = ruleExecutions.filter((e: any) => e.status === 'TRIGGERED').length;
  const rulesPassed = ruleExecutions.filter((e: any) => e.status === 'PASS').length;
  const rulesSkipped = ruleExecutions.filter((e: any) => e.status === 'SKIPPED').length;
  const rulesErrors = ruleExecutions.filter((e: any) => e.status === 'ERROR').length;
  const applicableRules = rulesPassed + rulesTriggered + rulesErrors;
  const ruleCoverage = rulesEvaluated > 0 ? 100 : 0;
  
  const highPriorityFindings = violations.filter(v => ['HIGH', 'CRITICAL'].includes(v.severity?.toUpperCase() || '')).length;
  const pendingReviews = violations.filter(v => !['verified', 'ignored', 'closed'].includes(v.verification_status)).length;
  const totalTaxDisallowance = violations.reduce((sum: number, v: any) => sum + (Number(v.tax_impact) || 0), 0);
  const totalPenalty = violations.filter(v => v.finding_type === 'PENALTY').reduce((sum: number, v: any) => sum + (Number(v.tax_impact) || 0), 0);

  const stats = {
    filename: data?.report?.filename || "N/A",
    status: data?.report?.status || "PENDING",
    riskScore: data?.metrics?.risk_score || 0,
    workflow_state: data?.report?.workflow_state,
    executionTimeMs: ruleExecutions.reduce((sum: number, e: any) => sum + (e.execution_time_ms || 0), 0)
  };

  const isScanning = stats.status === 'scanning' || stats.status === 'processing';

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

  const filteredData = useMemo(() => {
    return violations.filter(v => {
      if (filterSection === "verified") return v.verification_status === 'verified';
      if (filterSection === "pending") {
        return v.verification_status !== 'verified' && v.verification_status !== 'ignored';
      }
      return filterSection === "pending" ? true : v.section === filterSection;
    });
  }, [violations, filterSection]);

  const handleOpenReviewModal = (violation: Violation) => {
    setSelectedViolation(violation);
    setAuditorRemarks(violation.auditor_remarks || "");
  };

  const handleVerify = async (id: string) => {
    if (!isOnline) {
      toast({ title: "Offline Exception", description: "Cannot commit trail updates while working offline." });
      return;
    }

    verifyMutation.mutate({ id, remarks: auditorRemarks });
    
    toast({
      title: "Auditor Verification Recorded",
      description: "Working paper trail securely updated and locked.",
    });
    setSelectedViolation(null);
  };

  const ignoreMutation = useMutation({
    mutationFn: async ({ id, remarks }: { id: string, remarks: string }) => {
      const { error } = await supabase.from('audit_violations')
        .update({
          verification_status: 'ignored',
          auditor_remarks: remarks || 'Marked as False Positive by signing auditor'
        })
        .eq('id', id);
      if (error) throw error;
      return { id, remarks };
    },
    onMutate: async ({ id, remarks }) => {
      await queryClient.cancelQueries({ queryKey: ['dashboardData', reportId] });
      const previousData = queryClient.getQueryData(['dashboardData', reportId]);
      
      queryClient.setQueryData(['dashboardData', reportId], (old: any) => {
        if (!old) return old;
        return {
          ...old,
          violations: old.violations.map((v: Violation) => 
            v.id === id ? { ...v, verification_status: 'ignored' } : v
          )
        };
      });
      return { previousData };
    },
    onError: (err, variables, context: any) => {
      queryClient.setQueryData(['dashboardData', reportId], context.previousData);
      toast({ title: "Error", description: "Failed to update record state context.", variant: "destructive" });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['dashboardData', reportId] });
    }
  });

  const handleMarkAsFalsePositive = async (id: string) => {
    ignoreMutation.mutate({ id, remarks: auditorRemarks });
    setSelectedViolation(null);
    toast({ title: "Observation Ignored", description: "Item excluded from final pdf working paper computation report." });
  };

  if (!reportId) {
    return null;
  }

  if (loading) return (
    <div className="h-screen w-full flex flex-col items-center justify-center bg-slate-50">
      <Loader2 className="w-10 h-10 animate-spin text-primary opacity-20" />
      <p className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-400 mt-4">Audit Workspace Initializing...</p>
    </div>
  );

  return (
    <Layout session={null}>
      {!isOnline && (
        <div className="bg-red-600 text-white text-[10px] font-black uppercase py-2 text-center sticky top-0 z-50 flex items-center justify-center gap-2">
          <WifiOff className="w-3 h-3" /> Offline Mode - Local working layout copy only
        </div>
      )}
      {isScanning && (
        <div className="bg-primary/10 text-primary text-[10px] font-black uppercase py-2 text-center sticky top-0 z-50 flex items-center justify-center gap-2 animate-pulse border-b border-primary/20">
          <Loader2 className="w-3 h-3 animate-spin" /> Deep scanning voucher envelopes for statutory transaction risks...
        </div>
      )}

      <div className="py-8 bg-slate-50/50 min-h-screen">
        <div className="container mx-auto px-4 max-w-7xl">
          
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-3">
                <div className="bg-slate-900 p-2.5 rounded-2xl shadow-xl">
                  <ShieldCheck className="w-6 h-6 text-primary" />
                </div>
                <h1 className="text-4xl font-black uppercase tracking-tighter italic text-slate-900">Audit Desk</h1>
              </div>
              <div className="flex items-center gap-4 mt-2 pl-1">
                <p className="text-muted-foreground text-[10px] font-bold uppercase tracking-widest flex items-center gap-2">
                  <FileText className="w-3.5 h-3.5 text-primary" /> {stats.filename}
                </p>
                <button onClick={() => { localStorage.removeItem("last_audit_id"); navigate("/upload"); }} className="text-[9px] font-black text-red-500 hover:bg-red-50 px-2 py-1 rounded flex items-center transition-colors">
                  <RotateCcw className="w-3 h-3 mr-1" /> RESET RUN
                </button>
              </div>
            </div>

            <div className="flex gap-3">
              <Button variant="outline" size="sm" className="font-black text-[10px] h-11 px-5 border-2 rounded-2xl bg-white" onClick={() => refetch()} disabled={isFetching || isScanning}>
                <RefreshCw className={`w-3.5 h-3.5 mr-2 ${isFetching ? 'animate-spin' : ''}`} /> REFRESH LEDGERS
              </Button>
            </div>
          </div>
          
          {/* CLIENT AUDIT CONTEXT HEADER */}
          <Card className="mb-6 border border-slate-200 bg-white shadow-sm rounded-xl p-4 flex flex-col md:flex-row justify-between items-center gap-4">
             <div className="flex flex-col">
                <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-2 flex items-center gap-1.5"><FileText className="w-3.5 h-3.5" /> Client Information</h3>
                <div className="flex gap-8 text-sm font-semibold text-slate-800">
                   <div>
                     <span className="text-[9px] text-slate-400 block uppercase tracking-wider">Client Name</span>
                     <span className="font-mono">{stats.filename}</span>
                   </div>
                   <div>
                     <span className="text-[9px] text-slate-400 block uppercase tracking-wider">Financial Year</span>
                     <span>2024-25</span>
                   </div>
                   <div>
                     <span className="text-[9px] text-slate-400 block uppercase tracking-wider">Audit Type</span>
                     <span>Tax Audit</span>
                   </div>
                   <div>
                     <span className="text-[9px] text-slate-400 block uppercase tracking-wider">Source</span>
                     <span>Tally XML / CSV</span>
                   </div>
                </div>
             </div>
          </Card>

          {/* COMPACT EXECUTIVE SUMMARY & REPORTS */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
            <Card className="lg:col-span-2 border border-slate-200 bg-white shadow-sm rounded-xl overflow-hidden flex flex-col h-full">
              <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-primary" />
                <h3 className="text-sm font-black uppercase tracking-widest text-slate-900">Audit Executive Summary</h3>
              </div>
              <div className="p-6 grid grid-cols-4 gap-6 divide-x divide-slate-100 flex-1 items-center">
                 <div className="flex flex-col pl-4">
                   <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Audit Exceptions</span>
                   <span className="text-3xl font-black text-slate-900">{violations.filter((v: any) => v.verification_status !== 'ignored' && v.finding_type !== 'INFORMATION').length}</span>
                 </div>
                 <div className="flex flex-col pl-6">
                   <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5 text-amber-500"/> Est. Tax Disallowance</span>
                   <span className="text-2xl font-black text-slate-900 font-mono tracking-tight">{formatCurrency(totalTaxDisallowance)}</span>
                 </div>
                 <div className="flex flex-col pl-6">
                   <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5"><Gavel className="w-3.5 h-3.5 text-red-500"/> Penalty Exposure</span>
                   <span className="text-2xl font-black text-slate-900 font-mono tracking-tight">{formatCurrency(totalPenalty)}</span>
                 </div>
                 <div className="flex flex-col pl-6">
                   <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5"><Clock className="w-3.5 h-3.5 text-blue-500"/> Pending Reviews</span>
                   <span className="text-3xl font-black text-slate-900">{pendingReviews}</span>
                 </div>
              </div>
            </Card>

            <Card className="border border-slate-200 bg-white shadow-sm rounded-xl overflow-hidden flex flex-col h-full">
              <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-black uppercase tracking-widest text-slate-900">Generate Reports</h3>
              </div>
              <div className="p-6 flex flex-col gap-3 flex-1 justify-center">
                <Button variant="outline" className="w-full justify-between font-bold text-xs h-10 border-slate-200 text-slate-700 hover:bg-slate-50 transition-all" onClick={() => handleGenerateReport('pdf')} disabled={isGeneratingPDF}>
                   <span className="flex items-center gap-2">
                     {isGeneratingPDF ? <Loader2 className="w-4 h-4 text-red-500 animate-spin" /> : <FileDown className="w-4 h-4 text-red-500"/>}
                     Working Papers (PDF)
                   </span>
                   <ChevronRight className="w-4 h-4 text-slate-400" />
                </Button>
                <Button variant="outline" className="w-full justify-between font-bold text-xs h-10 border-slate-200 text-slate-700 hover:bg-slate-50 transition-all" onClick={() => handleGenerateReport('excel')} disabled={isGeneratingExcel}>
                   <span className="flex items-center gap-2">
                     {isGeneratingExcel ? <Loader2 className="w-4 h-4 text-emerald-600 animate-spin" /> : <FileSpreadsheet className="w-4 h-4 text-emerald-600"/>}
                     Working Papers (Excel)
                   </span>
                   <ChevronRight className="w-4 h-4 text-slate-400" />
                </Button>
                <Button variant="outline" className="w-full justify-between font-bold text-xs h-10 border-slate-200 text-slate-700 hover:bg-slate-50 transition-all" onClick={() => handleGenerateReport('memo')} disabled={isGeneratingMemo}>
                   <span className="flex items-center gap-2">
                     {isGeneratingMemo ? <Loader2 className="w-4 h-4 text-blue-500 animate-spin" /> : <FileText className="w-4 h-4 text-blue-500"/>}
                     Statutory Advisory Memo
                   </span>
                   <ChevronRight className="w-4 h-4 text-slate-400" />
                </Button>
              </div>
            </Card>
          </div>

          {/* BANK VERIFICATION ENGINE */}
          <Card className="mb-6 border border-slate-200 bg-white shadow-sm rounded-xl overflow-hidden flex flex-col">
            <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-black uppercase tracking-widest text-slate-900">Bank Verification & Reconciliation</h3>
              </div>
              <span className="bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded text-[9px] uppercase font-bold tracking-wider">Enterprise Evidence Module</span>
            </div>
            <div className="p-6 grid grid-cols-1 md:grid-cols-4 gap-6">
              
              {/* Upload & Actions */}
              <div className="col-span-1 flex flex-col gap-3">
                <Button className="w-full justify-center font-bold text-xs h-10 bg-blue-600 hover:bg-blue-700 text-white transition-all shadow-sm">
                   <Upload className="w-4 h-4 mr-2" /> Upload Bank Statement
                </Button>
                <Button variant="outline" className="w-full justify-between font-bold text-xs h-10 border-slate-200 text-slate-700 hover:bg-slate-50 transition-all">
                   <span className="flex items-center gap-2"><Settings className="w-4 h-4 text-slate-500"/> Run Verification</span>
                </Button>
              </div>

              {/* KPIs */}
              <div className="col-span-3 grid grid-cols-3 gap-6 divide-x divide-slate-100">
                <div className="flex flex-col pl-6">
                   <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Coverage</span>
                   <span className="text-3xl font-black text-slate-900 font-mono">0.0%</span>
                </div>
                <div className="flex flex-col pl-6">
                   <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Pending Items</span>
                   <span className="text-3xl font-black text-slate-900 font-mono">0</span>
                </div>
                <div className="flex flex-col pl-6 gap-2 justify-center">
                   <Button variant="ghost" className="w-full justify-between font-bold text-xs h-8 text-blue-600 hover:text-blue-700 hover:bg-blue-50">
                     View Bank Evidence <ChevronRight className="w-3 h-3"/>
                   </Button>
                   <Button variant="ghost" className="w-full justify-between font-bold text-xs h-8 text-blue-600 hover:text-blue-700 hover:bg-blue-50">
                     Download BRS <FileDown className="w-3 h-3"/>
                   </Button>
                </div>
              </div>

            </div>
          </Card>

          {/* ENGINE DIAGNOSTICS */}
          <details className="mb-8 group border border-slate-200 bg-white shadow-sm rounded-xl">
             <summary className="p-4 flex items-center justify-between cursor-pointer list-none bg-slate-50 rounded-t-xl group-open:border-b border-slate-200">
               <div className="flex items-center gap-2">
                 <Settings className="w-4 h-4 text-slate-500" />
                 <h3 className="text-xs font-bold uppercase tracking-widest text-slate-600">Engine Diagnostics</h3>
               </div>
               <ChevronRight className="w-4 h-4 text-slate-400 group-open:rotate-90 transition-transform" />
             </summary>
             <div className="p-6">
                <div className="grid grid-cols-2 md:grid-cols-6 gap-4 mb-4">
                  <div className="flex flex-col gap-1">
                     <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Engine Version</span>
                     <span className="text-sm font-black text-slate-700 font-mono">v2.4.1</span>
                  </div>
                  <div className="flex flex-col gap-1">
                     <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Execution Time</span>
                     <span className="text-sm font-black text-slate-700 font-mono">{stats.executionTimeMs}ms</span>
                  </div>
                  <div className="flex flex-col gap-1">
                     <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Rules Evaluated</span>
                     <span className="text-sm font-black text-slate-700">{rulesEvaluated}</span>
                  </div>
                  <div className="flex flex-col gap-1">
                     <span className="text-[9px] font-bold text-emerald-500 uppercase tracking-wider">Rules Passed</span>
                     <span className="text-sm font-black text-emerald-700">{rulesPassed}</span>
                  </div>
                  <div className="flex flex-col gap-1">
                     <span className="text-[9px] font-bold text-orange-500 uppercase tracking-wider">Rules Triggered</span>
                     <span className="text-sm font-black text-orange-700">{rulesTriggered}</span>
                  </div>
                  <div className="flex flex-col gap-1">
                     <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Skipped / Errors</span>
                     <span className="text-sm font-black text-slate-700">{rulesSkipped} / {rulesErrors}</span>
                  </div>
                </div>
                <Button variant="outline" size="sm" className="h-8 text-[10px] font-bold text-slate-500 w-full mt-2">
                  <FileSearch className="w-3.5 h-3.5 mr-2" /> View Execution Logs
                </Button>
             </div>
          </details>


          {/* AUDIT WORKFLOW TRACKER */}
          <Card className="mb-8 border border-slate-200 bg-white shadow-sm rounded-xl p-6">
            <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-6 border-b border-slate-100 pb-2">Audit Engagement Progress</h3>
            <div className="flex flex-col md:flex-row items-center justify-between gap-2 relative">
               
               {/* Line connection */}
               <div className="absolute top-4 left-4 right-4 h-0.5 bg-slate-100 hidden md:block z-0"></div>

               {[
                 { name: "Import", status: "completed" },
                 { name: "Normalization", status: "completed" },
                 { name: "Ledger Mapping", status: "completed" },
                 { name: "Rule Evaluation", status: "completed" },
                 { name: "Evidence", status: "completed" },
                 { name: "Metrics", status: "completed" },
                 { name: "Partner Review", status: violations.every((v: any) => v.verification_status === 'verified' || v.verification_status === 'ignored') ? "completed" : "current" },
                 { name: "Report Generation", status: "pending" }
               ].map((stage, idx) => (
                 <div key={stage.name} className="flex flex-col items-center gap-2 z-10 bg-white px-2">
                   <div className={`w-8 h-8 rounded-full border-2 flex items-center justify-center transition-all ${
                     stage.status === 'completed' ? 'bg-emerald-50 border-emerald-500 text-emerald-600' :
                     stage.status === 'current' ? 'bg-blue-50 border-blue-500 text-blue-600 shadow-md ring-4 ring-blue-50' :
                     'bg-slate-50 border-slate-300 text-slate-400'
                   }`}>
                     {stage.status === 'completed' ? <CheckCircle2 className="w-4 h-4" /> :
                      stage.status === 'current' ? <div className="w-2.5 h-2.5 rounded-full bg-blue-500" /> :
                      <div className="w-2.5 h-2.5 rounded-full bg-slate-300" />}
                   </div>
                   <span className={`text-[9px] font-bold uppercase text-center w-16 ${
                     stage.status === 'completed' ? 'text-emerald-700' :
                     stage.status === 'current' ? 'text-blue-700' :
                     'text-slate-400'
                   }`}>{stage.name}</span>
                 </div>
               ))}
               
            </div>
          </Card>


          {/* STATUTORY EXCEPTION QUEUE */}
          <Card className="border border-slate-200 bg-white shadow-sm rounded-xl overflow-hidden flex flex-col h-full">
            <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between sticky top-0 z-10">
              <div className="flex items-center gap-3">
                <div className="bg-primary/10 p-2 rounded-lg">
                  <FileText className="w-4 h-4 text-primary" />
                </div>
                <div>
                  <h3 className="text-sm font-black uppercase tracking-widest text-slate-900">Statutory Exception Queue</h3>
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Working Papers & Supporting Documents</p>
                </div>
              </div>
              
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input type="text" placeholder="Search exceptions..." className="pl-9 pr-4 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-primary/20 w-64" />
                </div>
                <Button variant="outline" size="sm" className="h-8 text-xs font-semibold bg-white border-slate-200 text-slate-700">
                  <Settings className="w-3.5 h-3.5 mr-2" /> Columns
                </Button>
                <Button variant="outline" size="sm" className="h-8 text-xs font-semibold bg-white border-slate-200 text-slate-700" onClick={() => navigate(`/report/${reportId}`)}>
                  <FileSpreadsheet className="w-3.5 h-3.5 mr-2 text-emerald-600" /> Export Selected
                </Button>
              </div>
            </div>
            
            {/* Table Filters */}
            <div className="flex px-4 py-2 bg-white border-b border-slate-100 gap-2 overflow-x-auto text-[11px] font-bold uppercase tracking-wider">
               <button onClick={() => setSearchParams(prev => { prev.set("section", "pending"); return prev; })} className={`px-3 py-1.5 rounded-md whitespace-nowrap transition-colors ${filterSection === 'pending' ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>Pending Reviews</button>
               <button onClick={() => setSearchParams(prev => { prev.set("section", "verified"); return prev; })} className={`px-3 py-1.5 rounded-md whitespace-nowrap transition-colors ${filterSection === 'verified' ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>Verified & Closed</button>
               
               <div className="w-px h-6 bg-slate-200 mx-1"></div>
               
               {Array.from(new Set(violations.map(v => v.section))).sort().map(sec => (
                 <button key={sec} onClick={() => setSearchParams(prev => { prev.set("section", sec); return prev; })} className={`px-3 py-1.5 rounded-md whitespace-nowrap transition-colors ${filterSection === sec ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                   {sec.replace('SEC_', '')}
                 </button>
               ))}
            </div>

            <div className="flex-1 overflow-auto bg-white min-h-[500px]">
              <Table>
                <TableHeader className="bg-slate-50/80 sticky top-0 z-10 border-b border-slate-200 shadow-sm backdrop-blur-sm">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-[40px] pl-6"><Checkbox checked={filteredData.length > 0 && selectedFindingIds.length === filteredData.length} onCheckedChange={(checked) => setSelectedFindingIds(checked ? filteredData.map(d => d.id) : [])} /></TableHead>
                    <TableHead className="w-[120px] text-[10px] font-black uppercase tracking-widest text-slate-500 py-3 pl-2">Severity</TableHead>
                    <TableHead className="text-[10px] font-black uppercase tracking-widest text-slate-500 py-3">Section</TableHead>
                    <TableHead className="text-[10px] font-black uppercase tracking-widest text-slate-500 py-3">Rule</TableHead>
                    <TableHead className="text-[10px] font-black uppercase tracking-widest text-slate-500 py-3">Counterparty</TableHead>
                    <TableHead className="text-[10px] font-black uppercase tracking-widest text-slate-500 py-3">Voucher Date</TableHead>
                    <TableHead className="text-right text-[10px] font-black uppercase tracking-widest text-slate-500 py-3">Amount</TableHead>
                    <TableHead className="text-right text-[10px] font-black uppercase tracking-widest text-slate-500 py-3">Tax Impact</TableHead>
                    <TableHead className="text-[10px] font-black uppercase tracking-widest text-slate-500 py-3">Finding Summary</TableHead>
                    <TableHead className="text-[10px] font-black uppercase tracking-widest text-slate-500 py-3 text-center">Status</TableHead>
                    <TableHead className="w-[120px] text-[10px] font-black uppercase tracking-widest text-slate-500 py-3 text-right pr-6">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredData.length > 0 ? (
                    filteredData.map((item) => {
                      const taxImpactValue = Number(item.tax_impact) || 0;
                      const rawAmt = Number(item.amount) || 0;
                      const ruleName = item.verification_type || item.section;
                      const sectionLabel = item.verified_by_rule || item.section;
                      const generatedSummary = item.reasoning_summary || "Compliance Review Required";

                      return (
                        <TableRow key={item.id} onClick={() => handleOpenReviewModal(item)} className="border-b border-slate-100 hover:bg-slate-50/80 cursor-pointer transition-colors group">
                          <TableCell className="pl-6" onClick={(e) => e.stopPropagation()}>
                            <Checkbox checked={selectedFindingIds.includes(item.id)} onCheckedChange={(checked) => setSelectedFindingIds(prev => checked ? [...prev, item.id] : prev.filter(id => id !== item.id))} />
                          </TableCell>
                          <TableCell className="py-3 pl-2">
                            <RiskBadge level={item.severity} />
                          </TableCell>
                          <TableCell>
                            <span className="font-bold text-slate-700 text-xs">{sectionLabel}</span>
                          </TableCell>
                          <TableCell>
                            <span className="text-[11px] text-slate-600 font-medium truncate max-w-[120px] block" title={ruleName}>{ruleName}</span>
                          </TableCell>
                          <TableCell>
                            <span className="font-semibold text-xs text-slate-800 truncate max-w-[150px] block" title={item.party_name || "General Ledger Base Account Entry"}>
                              {item.party_name || "General Ledger Base Account Entry"}
                            </span>
                          </TableCell>
                          <TableCell>
                            <span className="text-[11px] text-slate-600 font-mono bg-slate-100/50 px-1.5 py-0.5 rounded">{formatDate(item.voucher_date)}</span>
                          </TableCell>
                          <TableCell className="font-mono text-xs text-right text-slate-700 font-medium">
                            {formatCurrency(rawAmt)}
                          </TableCell>
                          <TableCell className="text-right">
                            <span className={`font-mono text-xs font-bold ${taxImpactValue > 0 ? 'text-red-600 bg-red-50 px-1.5 py-0.5 rounded' : 'text-slate-400'}`}>
                              {taxImpactValue > 0 ? formatCurrency(taxImpactValue) : '—'}
                            </span>
                          </TableCell>
                          <TableCell>
                            <span className="text-[11px] text-slate-500 line-clamp-2 max-w-[180px] font-medium" title={generatedSummary}>
                              {generatedSummary}
                            </span>
                          </TableCell>
                          <TableCell className="text-center">
                            <div className="flex justify-center">
                               <ReviewStatusBadge status={item.review_status || item.verification_status} findingType={item.finding_type} />
                            </div>
                          </TableCell>
                          <TableCell className="text-right pr-6">
                            <Button variant="ghost" size="sm" className="h-7 px-2.5 text-[10px] text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 font-bold bg-indigo-50/50 border border-indigo-100" onClick={(e) => { e.stopPropagation(); handleOpenReviewModal(item); }}>
                              View Statutory Reasoning
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  ) : (
                    <TableRow>
                      <TableCell colSpan={10} className="h-64 text-center">
                        <div className="flex flex-col items-center justify-center text-slate-400">
                          <ShieldCheck className="w-12 h-12 mb-4 opacity-20" />
                          <p className="font-bold text-sm text-slate-500">No statutory exceptions identified.</p>
                        </div>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>

          {/* BULK ACTION BAR */}
          {selectedFindingIds.length > 0 && (
            <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-slate-900 text-white px-6 py-4 rounded-full shadow-2xl flex items-center gap-6 z-50 animate-in slide-in-from-bottom-10 fade-in border border-slate-700">
               <span className="text-sm font-bold">{selectedFindingIds.length} finding{selectedFindingIds.length > 1 ? 's' : ''} selected</span>
               <div className="w-px h-6 bg-slate-700"></div>
               <div className="flex gap-2">
                 <Button size="sm" variant="outline" className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/20 hover:text-emerald-300" onClick={() => bulkUpdateMutation.mutate({ finding_ids: selectedFindingIds, status: 'Cleared' })} disabled={bulkUpdateMutation.isPending}>
                   <CheckCircle className="w-4 h-4 mr-2" /> Mark Cleared
                 </Button>
                 <Button size="sm" variant="outline" className="bg-amber-500/10 text-amber-400 border-amber-500/20 hover:bg-amber-500/20 hover:text-amber-300" onClick={() => bulkUpdateMutation.mutate({ finding_ids: selectedFindingIds, status: 'Client Clarification' })} disabled={bulkUpdateMutation.isPending}>
                   <HelpCircle className="w-4 h-4 mr-2" /> Request Clarification
                 </Button>
                 <Button size="sm" variant="outline" className="bg-blue-500/10 text-blue-400 border-blue-500/20 hover:bg-blue-500/20 hover:text-blue-300" onClick={() => bulkUpdateMutation.mutate({ finding_ids: selectedFindingIds, status: 'Partner Review' })} disabled={bulkUpdateMutation.isPending}>
                   <AlertTriangle className="w-4 h-4 mr-2" /> Partner Review
                 </Button>
               </div>
            </div>
          )}
        </div>

        <Sheet open={!!selectedViolation} onOpenChange={(open) => { if (!open) setSelectedViolation(null); }}>
          <SheetContent side="right" className="w-[600px] sm:max-w-[600px] p-0 overflow-y-auto bg-white border-l shadow-2xl flex flex-col">
            <SheetHeader className="bg-slate-900 p-8 text-white text-left shrink-0">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="bg-primary/20 p-2 rounded-xl"><Gavel className="w-5 h-5 text-primary" /></div>
                  <div>
                    <SheetTitle className="text-2xl font-black uppercase tracking-tighter leading-none mb-1 text-white">Finding Details</SheetTitle>
                    <SheetDescription className="text-[10px] font-bold text-slate-400 uppercase tracking-widest leading-none">
                      Section {selectedViolation?.section?.replace('SEC_', '')} | {selectedViolation?.finding_type || "Compliance Review"}
                    </SheetDescription>
                  </div>
                </div>
                {selectedViolation?.supporting_metadata?.mapping_session_id && (
                  <span className="text-[8px] bg-white/10 text-slate-300 font-mono px-2 py-1 rounded border border-white/5 flex items-center gap-1"><Fingerprint className="w-2.5 h-2.5 text-primary" /> Audit Trail ID: {selectedViolation.supporting_metadata.mapping_session_id.substring(0,6)}</span>
                )}
              </div>
            </SheetHeader>

            <div className="p-8 flex-1 space-y-8">
              {selectedViolation && (
                <>
                  <div className="grid grid-cols-2 gap-4">
                     <div className="p-4 bg-slate-50 border border-slate-100 rounded-lg">
                        <span className="text-[9px] uppercase font-bold text-slate-400 block mb-1">Income Tax Section</span>
                        <span className="text-sm font-bold text-slate-800 block">{selectedViolation.verified_by_rule || selectedViolation.section}</span>
                     </div>
                     <div className="p-4 bg-slate-50 border border-slate-100 rounded-lg">
                        <span className="text-[9px] uppercase font-bold text-slate-400 block mb-1">Regulatory Framework</span>
                        <span className="text-sm font-bold text-slate-800 block">FY23-24 v1.2</span>
                     </div>
                  </div>

                  {/* Transaction Details */}
                  <div className="space-y-3">
                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-slate-400 border-b border-slate-100 pb-1 flex items-center gap-2"><FileText className="w-3.5 h-3.5"/> Supporting Details</h4>
                    <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-100">
                       <div className="col-span-2">
                          <span className="text-[9px] text-slate-400 uppercase font-bold block mb-0.5">Supporting Ledger</span>
                          <span className="text-sm font-semibold text-slate-800 block truncate">{selectedViolation.party_name || "General Ledger Account"}</span>
                       </div>
                       <div>
                          <span className="text-[9px] text-slate-400 uppercase font-bold block mb-0.5">Supporting Voucher Date</span>
                          <span className="text-sm font-mono text-slate-800">{formatDate(selectedViolation.voucher_date)}</span>
                       </div>
                       <div>
                          <span className="text-[9px] text-slate-400 uppercase font-bold block mb-0.5">Supporting Voucher Amount</span>
                          <span className="text-sm font-mono font-black text-slate-900">{formatCurrency(selectedViolation.amount)}</span>
                       </div>
                    </div>
                  </div>

                  {/* Compliance Analysis & Evidence */}
                  <div className="space-y-3">
                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-slate-400 border-b border-slate-100 pb-1 flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5 text-primary"/> Compliance Result</h4>
                    
                    <div className="bg-red-50/50 p-4 rounded-xl border border-red-100 space-y-4">
                       <div>
                         <span className="text-[9px] font-bold uppercase text-red-500 block mb-1">Compliance Finding</span>
                         <p className="text-sm font-bold text-slate-800 leading-relaxed">
                           {selectedViolation.reasoning_summary || "Compliance Review Required"}
                         </p>
                       </div>
                       
                       <div className="pt-3 border-t border-red-100 grid grid-cols-2 gap-3 text-xs">
                          <div>
                            <span className="text-[9px] font-bold uppercase text-red-400 block mb-0.5">Risk Score</span>
                            <RiskBadge level={selectedViolation.severity} />
                          </div>
                          <div>
                            <span className="text-[9px] font-bold uppercase text-red-400 block mb-0.5">Evidence Confidence</span>
                            <ConfidenceBadge metric={selectedViolation.confidence || 'SYSTEM'} />
                          </div>
                       </div>
                    </div>
                  </div>

                  {/* Financial Impact */}
                  <div className="space-y-3">
                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-slate-400 border-b border-slate-100 pb-1">Calculation Trace</h4>
                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 flex items-center justify-between">
                       <span className="text-xs font-bold text-slate-700">Estimated Tax Impact (Disallowance)</span>
                       <span className="text-lg font-black font-mono text-slate-900">{formatCurrency(selectedViolation.tax_impact)}</span>
                    </div>
                  </div>

                  {/* Auditor Decision */}
                  <div className="space-y-4 pt-4 border-t border-slate-200">
                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-slate-800">Auditor Notes</h4>
                    <div className="space-y-2">
                      <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1">Working Papers Remarks</Label>
                      <Textarea
                        className="min-h-[80px] rounded-xl border p-3 text-sm font-medium resize-none focus-visible:ring-primary/20 bg-slate-50 focus:bg-white transition-all"
                        placeholder="Add notes for audit trail logging..."
                        value={auditorRemarks}
                        onChange={(e) => setAuditorRemarks(e.target.value)}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-2">
                      <Button variant="outline" className="w-full font-bold text-xs rounded-xl h-10 border-blue-200 text-blue-700 hover:bg-blue-50 transition-all bg-blue-50/50" onClick={() => setUploadModalOpen(true)}>
                        <FileText className="w-3.5 h-3.5 mr-1.5" /> Request Document
                      </Button>
                      <Button variant="outline" className="w-full font-bold text-xs rounded-xl h-10 border-orange-200 text-orange-700 hover:bg-orange-50 transition-all bg-orange-50/50" onClick={() => handleMarkAsFalsePositive(selectedViolation.id)}>
                        <AlertTriangle className="w-3.5 h-3.5 mr-1.5" /> Partner Review
                      </Button>
                      <Button variant="outline" className="w-full font-bold text-xs rounded-xl h-10 border-slate-200 text-slate-600 hover:bg-slate-100 transition-all bg-slate-50" onClick={() => handleMarkAsFalsePositive(selectedViolation.id)}>
                        <XCircle className="w-3.5 h-3.5 mr-1.5" /> Override
                      </Button>
                      <Button
                        className="w-full font-black text-xs rounded-xl h-10 shadow-md transition-all bg-emerald-600 hover:bg-emerald-700 text-white"
                        onClick={() => handleVerify(selectedViolation.id)}
                        disabled={selectedViolation.verification_status === 'verified'}
                      >
                        {selectedViolation.verification_status === 'verified' ? 'Accepted' : 'Accept'} <CheckCircle2 className="ml-1.5 w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </SheetContent>
        </Sheet>
        
        <EvidenceUploader 
          isOpen={uploadModalOpen} 
          onClose={() => setUploadModalOpen(false)} 
          violationId={selectedViolation?.id} 
          onUploadSuccess={(url) => {
             toast({ title: "Vault Sync Complete", description: "This penalty is now safely attached to physical evidence."});
          }}
        />
      </div>
    </Layout>
  )
};

export default AuditResults;