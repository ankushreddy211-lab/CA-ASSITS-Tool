import { useLocation, useNavigate, useParams } from "react-router-dom";
import Layout from "@/components/layout/Layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowRight, CheckCircle2, AlertTriangle, FileText } from "lucide-react";
import NavLink from "@/components/NavLink";

const GSTReconciliation = () => {
  const { reportId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  
  const result = location.state?.reconResult;

  if (!result) {
    return (
      <Layout>
        <div className="container mx-auto py-12 px-4 text-center">
          <h2 className="text-2xl font-bold mb-4">No Reconciliation Data Found</h2>
          <Button onClick={() => navigate(`/gst-upload/${reportId}`)}>Go to Upload</Button>
        </div>
      </Layout>
    );
  }

  const { gst_turnover, tally_turnover, variance, monthly_breakdown, sales_voucher_count } = result;

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(val);
  };

  const isMatched = variance < 10; // Allow small rounding differences

  return (
    <Layout>
      <div className="border-b bg-white sticky top-0 z-30 shadow-sm">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <NavLink href="/dashboard">Dashboard</NavLink>
            <span className="text-slate-300">/</span>
            <span className="font-semibold text-slate-900">GST Reconciliation</span>
            <span className="text-xs font-mono text-slate-400 bg-slate-100 px-2 py-1 rounded">
              ID: {reportId?.split('-')[0]}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <Button 
              className="bg-slate-900 text-white rounded-full font-bold px-6"
              onClick={() => navigate(`/results/${reportId}`)}
            >
               Proceed to Final Report <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </div>
        </div>
      </div>

      <div className="container mx-auto py-8 px-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <Card className="border-none shadow-lg rounded-3xl overflow-hidden relative">
            <div className="absolute top-0 right-0 p-6 opacity-10">
              <FileText className="w-24 h-24" />
            </div>
            <CardHeader>
              <CardTitle className="text-slate-500 uppercase tracking-widest text-xs font-black">
                GSTR-3B Outward Supplies
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-4xl font-black text-slate-900">{formatCurrency(gst_turnover)}</div>
              <p className="text-sm font-bold text-slate-400 mt-2">As per portal JSON</p>
            </CardContent>
          </Card>

          <Card className="border-none shadow-lg rounded-3xl overflow-hidden relative">
            <div className="absolute top-0 right-0 p-6 opacity-10">
              <FileText className="w-24 h-24" />
            </div>
            <CardHeader>
              <CardTitle className="text-slate-500 uppercase tracking-widest text-xs font-black">
                Tally Books Sales
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-4xl font-black text-slate-900">{formatCurrency(tally_turnover)}</div>
              <p className="text-sm font-bold text-slate-400 mt-2">Based on {sales_voucher_count} Vouchers</p>
            </CardContent>
          </Card>

          <Card className={`border-none shadow-lg rounded-3xl overflow-hidden relative ${isMatched ? 'bg-green-50' : 'bg-red-50'}`}>
            <div className="absolute top-0 right-0 p-6 opacity-10">
              {isMatched ? <CheckCircle2 className="w-24 h-24 text-green-900" /> : <AlertTriangle className="w-24 h-24 text-red-900" />}
            </div>
            <CardHeader>
              <CardTitle className={`uppercase tracking-widest text-xs font-black ${isMatched ? 'text-green-700' : 'text-red-700'}`}>
                Clause 44 Variance
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className={`text-4xl font-black ${isMatched ? 'text-green-900' : 'text-red-900'}`}>
                {formatCurrency(variance)}
              </div>
              <p className={`text-sm font-bold mt-2 ${isMatched ? 'text-green-600' : 'text-red-600'}`}>
                {isMatched ? 'Books match GST filings.' : 'Reconciliation differences detected.'}
              </p>
            </CardContent>
          </Card>
        </div>

        {monthly_breakdown && monthly_breakdown.length > 0 && (
          <Card className="border-none shadow-sm rounded-3xl overflow-hidden mb-8">
            <CardHeader className="bg-slate-50/50 border-b border-slate-100">
              <CardTitle className="text-sm font-black text-slate-800 uppercase tracking-widest">
                Monthly Breakdown (GSTR-3B)
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs text-slate-500 bg-slate-50 uppercase font-black tracking-wider">
                    <tr>
                      <th className="px-6 py-4">Return Period</th>
                      <th className="px-6 py-4 text-right">Taxable Value (txval)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {monthly_breakdown.map((row: any, i: number) => (
                      <tr key={i} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-6 py-4 font-bold text-slate-700">{row.period}</td>
                        <td className="px-6 py-4 font-mono text-right">{formatCurrency(row.gst_turnover)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        )}

      </div>
    </Layout>
  );
};

export default GSTReconciliation;
