import { useParams, useNavigate } from "react-router-dom";
import { useState, useEffect } from "react";
import Layout from "@/components/layout/Layout";
import LedgerMapper from "@/components/audit/LedgerMapper";
import { auditService } from "@/lib/audits";
import { Loader2, AlertCircle, RefreshCw } from "lucide-react";

const LedgerMapping = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [ledgers, setLedgers] = useState<string[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Safely redirect if Audit ID is missing from URL parameters
    if (!id) {
      console.error("No Audit Report ID provided in URL parameters.");
      navigate("/dashboard");
      return;
    }

    const fetchLedgers = async () => {
      try {
        setLoading(true);
        setError(null);
        const uniqueLedgers = await auditService.getUniqueLedgers(id);
        setLedgers(uniqueLedgers);
      } catch (err) {
        console.error("Failed to fetch unique ledgers:", err);
        setError("Failed to load unique ledger accounts. Please check your connection or re-upload the dataset.");
      } finally {
        setLoading(false);
      }
    };

    fetchLedgers();
  }, [id, navigate]);

  const handleMappingComplete = () => {
    if (id) {
      navigate(`/results/${id}`);
    }
  };

  return (
    <Layout>
      <div className="container mx-auto py-10">
        <div className="mb-8">
          <h1 className="text-2xl font-black uppercase tracking-tight text-slate-900">
            Configure Ledger Mappings
          </h1>
          <p className="text-sm text-slate-500">
            Map your ledger accounts to Income Tax Act statutory disallowance rules for Audit ID:{" "}
            <span className="font-mono font-bold text-primary">{id}</span>
          </p>
        </div>

        {loading ? (
          <div className="h-64 flex flex-col items-center justify-center bg-white border border-slate-200 rounded-xl shadow-sm">
            <Loader2 className="w-8 h-8 animate-spin text-primary mb-4" />
            <p className="text-slate-500 font-bold uppercase text-xs tracking-wider">
              Loading Ledger Workspace...
            </p>
          </div>
        ) : error ? (
          <div className="p-8 bg-red-50 border border-red-200 rounded-xl text-center max-w-lg mx-auto">
            <AlertCircle className="w-10 h-10 text-red-500 mx-auto mb-3" />
            <p className="text-red-900 font-bold text-base mb-1">Extraction Error</p>
            <p className="text-red-700 text-sm mb-6">{error}</p>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-red-600 text-white rounded-lg text-xs font-bold uppercase tracking-wider hover:bg-red-700 transition-colors shadow-sm"
            >
              <RefreshCw className="w-4 h-4" />
              Retry Connection
            </button>
          </div>
        ) : (
          <LedgerMapper
            reportId={id!}
            ledgers={ledgers}
            onMappingComplete={handleMappingComplete}
          />
        )}
      </div>
    </Layout>
  );
};

export default LedgerMapping;