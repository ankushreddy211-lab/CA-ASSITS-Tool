import { useParams } from "react-router-dom";
import Layout from "@/components/layout/Layout";
import { Button } from "@/components/ui/button";
import { FileDown, ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";

const AuditResults = () => {
  const { id } = useParams();

  return (
    <Layout>
      <div className="container mx-auto py-10">
        <div className="flex items-center justify-between mb-8">
          <Link to="/">
            <Button variant="ghost" size="sm" className="gap-2">
              <ArrowLeft className="w-4 h-4" /> Back to Library
            </Button>
          </Link>
          <Button className="gap-2 font-bold uppercase text-xs">
            <FileDown className="w-4 h-4" /> Export Statutory Pack
          </Button>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
          <h2 className="text-xl font-black uppercase italic mb-2">Audit Report Findings</h2>
          <p className="text-slate-500 text-sm mb-8 font-mono">ID: {id}</p>
          
          <div className="max-w-md mx-auto p-6 bg-slate-50 rounded-xl border border-dashed border-slate-300">
            <p className="text-slate-400 text-sm italic">
              Violation detection results for this ledger are loading...
            </p>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default AuditResults;