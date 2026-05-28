import { useParams } from "react-router-dom";
import Layout from "@/components/layout/Layout";
import LedgerMapper from "@/components/audit/LedgerMapper";

const LedgerMapping = () => {
  const { id } = useParams(); // Gets the Report ID from the URL

  return (
    <Layout>
      <div className="container mx-auto py-10">
        <div className="mb-8">
          <h1 className="text-2xl font-black uppercase tracking-tight text-slate-900">Configure Ledger</h1>
          <p className="text-sm text-slate-500">Map your columns for Audit ID: <span className="font-mono text-primary">{id}</span></p>
        </div>
        
        {/* Your existing component */}
        <LedgerMapper reportId={id} /> 
      </div>
    </Layout>
  );
};

export default LedgerMapping;