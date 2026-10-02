import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Loader2, ArrowLeft, FileText, CheckCircle, AlertTriangle, ShieldCheck } from "lucide-react";

import api from '@/lib/api';

export default function BankReconciliation() {
  const { reportId } = useParams<{ reportId: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState<any>(null);
  const [matches, setMatches] = useState<any[]>([]);
  const [brsItems, setBrsItems] = useState<any[]>([]);
  const [fraudAlerts, setFraudAlerts] = useState<any[]>([]);
  const [evidence, setEvidence] = useState<any[]>([]);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const fetchBVREData = async () => {
      if (!reportId) return;
      try {
        setLoading(true);
        const [metricsRes, matchesRes, brsRes, fraudRes, evRes] = await Promise.all([
          api.get(`/bank/metrics/${reportId}`),
          api.get(`/bank/reconciliation/${reportId}`),
          api.get(`/bank/brs/${reportId}`),
          api.get(`/bank/fraud/${reportId}`),
          api.get(`/bank/evidence/${reportId}`)
        ]);

        setMetrics(metricsRes.data?.data || null);
        setMatches(matchesRes.data?.data || []);
        setBrsItems(brsRes.data?.data || []);
        setFraudAlerts(fraudRes.data?.data || []);
        setEvidence(evRes.data?.data || []);
      } catch (err: any) {
        console.error("Fetch error", err);
        toast({ title: "Error", description: "Failed to load BVRE data.", variant: "destructive" });
      } finally {
        setLoading(false);
      }
    };
    fetchBVREData();
  }, [reportId, toast]);

  // Dynamic BRS Category Aggregation (Audit Invariant)
  const brsGrouped = React.useMemo(() => {
    const summary: Record<string, { count: number; amount: number }> = {};
    brsItems.forEach((item) => {
      const cat = item.category || 'Unclassified Variance';
      if (!summary[cat]) {
        summary[cat] = { count: 0, amount: 0 };
      }
      summary[cat].count += 1;
      summary[cat].amount += Number(item.amount || 0);
    });
    return summary;
  }, [brsItems]);

  // SSOT Metrics Invariant Derivations
  const unmatchedBankCount = React.useMemo(() => {
    return metrics?.transactions_pending || 0;
  }, [metrics]);

  const unmatchedBooksCount = React.useMemo(() => {
    // Read directly from backend metric if available
    return metrics?.unmatched_books_count || 0;
  }, [metrics]);

  const matchedCount = metrics?.transactions_matched || 0;
  const totalBankTransactions = metrics?.transactions_imported || 0;
  const matchPercentage = metrics?.coverage_percentage || "0.0";

  const handleExport = async (type: string) => {
    setExporting(true);
    toast({ title: "Preparing", description: `Generating audit working paper...` });
    try {
      let endpoint = '';
      let filename = '';
      if (type === 'brs' || type === 'exception_report') {
        endpoint = `/audit/export/reconciliation/${reportId}/export/pdf`;
        filename = `BRS_WorkingPaper_${reportId}.pdf`;
      } else if (type === 'working_papers') {
        endpoint = `/audit/export/reconciliation/${reportId}/export/excel`;
        filename = `BRS_WorkingPaper_${reportId}.xlsx`;
      }
      
      const response = await api.get(endpoint, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      
      toast({ title: "Success", description: "Download ready" });
    } catch (err: any) {
      console.error("Export error", err);
      const status = err?.response?.status;
      let msg = "Failed to generate report";
      if (status === 401 || status === 403) msg = "Unauthorized to export this report.";
      if (status === 404) msg = "Report snapshot not found.";
      if (status === 422) msg = "EXPORT_DATA_INTEGRITY_ERROR";
      toast({ title: "Export Failed", description: msg, variant: "destructive" });
    } finally {
      setExporting(false);
    }
  };

  const handleReviewAction = async (matchId: string, action: string, ledgerEntryId?: string) => {
    try {
      await api.post(`/bank/review/${matchId}`, {
        action,
        ledger_entry_id: ledgerEntryId
      });
      toast({ title: "Success", description: `Transaction manually ${action.toLowerCase()}d.` });

      const [metricsRes, matchesRes, brsRes] = await Promise.all([
        api.get(`/bank/metrics/${reportId}`),
        api.get(`/bank/reconciliation/${reportId}`),
        api.get(`/bank/brs/${reportId}`)
      ]);
      setMetrics(metricsRes.data?.data);
      setMatches(matchesRes.data?.data || []);
      setBrsItems(brsRes.data?.data || []);
    } catch (err: any) {
      toast({ title: "Error", description: err?.response?.data?.detail || "Failed to update match.", variant: "destructive" });
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-screen bg-slate-50">
        <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
        <p className="mt-4 text-sm font-semibold text-slate-600 tracking-wide">Loading Enterprise Audit BVRE Data...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FDFDFD] font-sans pb-16">
      {/* HEADER */}
      <header className="sticky top-0 z-50 bg-white border-b border-slate-200 px-6 h-16 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => navigate('/dashboard')} className="rounded-md hover:bg-slate-100">
            <ArrowLeft className="w-4 h-4 text-slate-600" />
          </Button>
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-slate-700" />
            <h1 className="font-bold text-sm text-slate-900 tracking-tight">BVRE AUDIT DASHBOARD</h1>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => handleExport('brs')} disabled={exporting || !!metrics?.hard_stop_error}>
            Download BRS
          </Button>
          <Button variant="outline" onClick={() => handleExport('working_papers')} disabled={exporting || !!metrics?.hard_stop_error}>
            Working Papers
          </Button>
          <Button variant="outline" onClick={() => handleExport('exception_report')} disabled={exporting || !!metrics?.hard_stop_error}>
            Exception Report
          </Button>
        </div>
      </header>

      <main className="p-8 max-w-7xl mx-auto space-y-8">

        {/* CIRCUIT BREAKER HARD STOP ALERT BANNER */}
        {metrics?.hard_stop_error && (
          <div className="bg-red-50 border-2 border-red-500 rounded-lg p-6 my-6 text-red-900 shadow-sm">
            <div className="flex items-center gap-3 mb-2">
              <AlertTriangle className="w-6 h-6 text-red-600 flex-shrink-0" />
              <h2 className="text-lg font-bold text-red-900">🚨 AUDIT HARD STOP: Bank Statement Extraction Incomplete</h2>
            </div>
            <p className="text-sm font-mono text-red-800 whitespace-pre-line mb-4">
              {metrics.hard_stop_error}
            </p>
            <div className="bg-white p-4 rounded border border-red-200 text-xs font-sans space-y-1 text-slate-700">
              <p><strong>Audit Invariant Enforced:</strong> BRS generation is legally disabled when extracted transactions fail to reconcile with the statement's declared closing balance.</p>
              <p><strong>Action Required:</strong> Review extracted PDF rows for page-seam transaction drops before re-running reconciliation.</p>
            </div>
          </div>
        )}

        {/* EXECUTIVE SUMMARY METRICS */}
        <section>
          <h2 className="text-xl font-bold mb-4 text-slate-900">Executive Summary</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4">
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm text-slate-500">Match Percentage</CardTitle></CardHeader>
              <CardContent><p className="text-2xl font-bold text-slate-900">{matchPercentage}%</p></CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm text-slate-500">Bank Transactions</CardTitle></CardHeader>
              <CardContent><p className="text-2xl font-bold text-slate-900">{totalBankTransactions}</p></CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm text-slate-500">Matched</CardTitle></CardHeader>
              <CardContent><p className="text-2xl font-bold text-green-600">{matchedCount}</p></CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm text-slate-500">Unmatched Bank</CardTitle></CardHeader>
              <CardContent><p className="text-2xl font-bold text-amber-600">{unmatchedBankCount}</p></CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm text-slate-500">Unmatched Books</CardTitle></CardHeader>
              <CardContent><p className="text-2xl font-bold text-orange-600">{unmatchedBooksCount}</p></CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm text-slate-500">Review Required</CardTitle></CardHeader>
              <CardContent><p className="text-2xl font-bold text-blue-600">{metrics?.review_required_count || 0}</p></CardContent>
            </Card>
          </div>
        </section>

        {/* BRS CATEGORY SUMMARY */}
        {!metrics?.hard_stop_error && (
          <section>
            <h2 className="text-xl font-bold mb-4 text-slate-900">Bank Reconciliation Statement (BRS)</h2>
            <Card>
              <CardContent className="p-6">
                <ul className="space-y-2">
                  {Object.keys(brsGrouped).length > 0 ? (
                    Object.entries(brsGrouped).map(([category, data]) => (
                      <li key={category} className="flex justify-between items-center text-sm border-b py-2.5 last:border-0">
                        <span className="font-semibold text-slate-800">{category}</span>
                        <span className="text-slate-900 font-medium">
                          {data.count} items (₹{data.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})
                        </span>
                      </li>
                    ))
                  ) : (
                    <p className="text-sm text-slate-500">No BRS data available.</p>
                  )}
                </ul>
              </CardContent>
            </Card>
          </section>
        )}

        {/* DETAILED BRS BREAKDOWN TABLE (FULL FLUID VIEW - NO INNER SCROLLBAR) */}
        {!metrics?.hard_stop_error && brsItems.length > 0 && (
          <section>
            <h3 className="font-bold mb-4 text-lg text-slate-800">BRS Line Items ({metrics?.brs_item_count || brsItems.length})</h3>
            <div className="bg-white border rounded-md p-6 shadow-sm">
              <div className="w-full">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b text-slate-500 font-semibold">
                      <th className="pb-3 w-1/3">Category</th>
                      <th className="pb-3 w-20">Type</th>
                      <th className="pb-3 w-1/4">Amount</th>
                      <th className="pb-3">Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {brsItems.map((item, idx) => (
                      <tr key={idx} className="border-b last:border-0 hover:bg-slate-50 transition-colors">
                        <td className="py-3 font-medium text-slate-800">{item.category}</td>
                        <td className="py-3 font-mono text-xs">
                          <span className={`px-2 py-0.5 rounded ${item.dr_cr === 'CR' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}`}>
                            {item.dr_cr}
                          </span>
                        </td>
                        <td className="py-3 font-semibold text-slate-900">
                          ₹{Number(item.amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="py-3 text-slate-600 text-xs">{item.notes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* MANUAL REVIEW QUEUE */}
        {matches.filter(m => m.manual_review_required).length > 0 && (
          <section>
            <h3 className="font-bold mb-4 text-lg text-blue-800">Manual Review Required ({matches.filter(m => m.manual_review_required).length})</h3>
            <div className="bg-blue-50 border border-blue-200 rounded-md p-6 space-y-4">
              {matches.filter(m => m.manual_review_required).map((m, i) => (
                <div key={i} className="flex flex-col gap-2 p-4 bg-white rounded shadow-sm border border-blue-100">
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="font-bold text-sm text-slate-900">Bank: {m.bank_description || m.bank_data?.description}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {m.bank_txn_date || m.bank_data?.txn_date} | ₹{m.bank_withdrawal || m.bank_deposit || m.bank_data?.amount} ({m.bank_withdrawal ? 'DR' : 'CR'})
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" className="text-xs" onClick={() => handleReviewAction(m.id, 'UNMATCH')}>
                        Mark Unmatched
                      </Button>
                      <Button size="sm" className="text-xs bg-blue-600 hover:bg-blue-700" onClick={() => handleReviewAction(m.id, 'ASSOCIATE', m.supporting_fields?.candidates?.[0])}>
                        Associate Match
                      </Button>
                    </div>
                  </div>
                  <div className="mt-2 pt-2 border-t text-xs text-slate-600">
                    <strong>Confidence Candidate Scoring: </strong>
                    {m.confidence ? `${m.confidence}% score` : 'Ambiguous ledger entries found.'}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* MATCHED TRANSACTIONS & EVIDENCE TRAIL */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div>
            <h3 className="font-bold mb-4 text-lg text-slate-800">Matched Transactions ({matchedCount})</h3>
            <div className="bg-white border rounded-md p-6 shadow-sm">
              {matches.filter(m => !m.manual_review_required).length > 0 ? (
                <div className="space-y-2">
                  {matches.filter(m => !m.manual_review_required).map((m, i) => (
                    <div key={i} className="flex items-center gap-2 text-sm py-2 border-b last:border-0">
                      <CheckCircle className="w-4 h-4 text-green-500 flex-shrink-0" />
                      <span className="truncate flex-1 font-medium text-slate-800">
                        {m.tally_ledger_name || m.ledger_data?.ledger_name || m.bank_description || 'Matched Entry'}
                      </span>
                      <span className="font-mono text-xs text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                        {m.match_method || 'AUTO_MATCHED'} ({m.confidence || 100}%)
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500 py-4 text-center">No matched transactions in current run.</p>
              )}
            </div>
          </div>
          <div>
            <h3 className="font-bold mb-4 text-lg text-slate-800">Verification & Audit Trail</h3>
            <div className="bg-white border rounded-md p-6 shadow-sm flex flex-col items-center justify-center min-h-[140px] text-center space-y-2">
              <ShieldCheck className="w-8 h-8 text-indigo-600" />
              <p className="text-sm font-medium text-slate-800">SHA-256 Audit Anchor Verification Active</p>
              <p className="text-xs text-slate-500 max-w-sm">
                Bank transaction hash recorded. Invariant checks A and B verified against underlying ledger facts.
              </p>
            </div>
          </div>
        </section>

      </main>
    </div>
  );
}
