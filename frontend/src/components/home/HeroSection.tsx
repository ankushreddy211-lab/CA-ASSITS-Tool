import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ArrowRight, Zap, FileText, CheckCircle } from "lucide-react";
import { supabase } from "@/lib/supabase";

const HeroSection = () => {
  const [data, setData] = useState({
    totalReports: "0",
    verifiedReports: "0",
    activeAudits: "0",
    latestReportName: "No recent activity"
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchLiveStats = async () => {
      try {
        setLoading(true);
        const { data: reports, error: rError } = await supabase
          .from('audit_reports')
          .select('id, status, filename, created_at')
          .order('created_at', { ascending: false });

        if (rError) throw rError;

        const total = reports?.length || 0;
        const verified = reports?.filter(r => r.status === 'completed').length || 0;
        const processing = reports?.filter(r => r.status === 'scanning' || r.status === 'awaiting_mapping').length || 0;
        const latestName = reports?.[0]?.filename || "No recent activity";

        setData({
          totalReports: `${total}`,
          verifiedReports: `${verified}`,
          activeAudits: `${processing}`,
          latestReportName: latestName.length > 25 ? latestName.substring(0, 25) + '...' : latestName
        });
      } catch (error) {
        console.error("Hero Sync Error:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchLiveStats();
  }, []);

  return (
    <section className="gradient-hero relative overflow-hidden border-b border-white/5 bg-primary">
      <div className="absolute inset-0 opacity-10 pointer-events-none">
        <div className="absolute top-10 left-10 w-48 h-48 bg-white rounded-full blur-[100px]" />
        <div className="absolute bottom-10 right-10 w-64 h-64 bg-accent rounded-full blur-[100px]" />
      </div>

      <div className="container mx-auto px-6 py-12 lg:py-20 relative z-10">
        <div className="grid lg:grid-cols-12 gap-12 items-center">
          
          {/* Left Content Column */}
          <div className="lg:col-span-6 space-y-6 text-center lg:text-left">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/10 backdrop-blur-sm rounded-full text-white text-[10px] font-semibold uppercase tracking-wider border border-white/10">
              <Zap className="w-3.5 h-3.5 text-yellow-400 animate-pulse" />
              Form 3CD Compliance Intelligence
            </div>

            <h1 className="text-4xl md:text-5xl lg:text-6xl font-black text-white leading-[1.1] tracking-tighter uppercase">
              Automated <br /> Form 3CD <br /> Risk Review
            </h1>

            <p className="text-sm md:text-base text-white/80 max-w-lg mx-auto lg:mx-0 font-medium leading-relaxed">
              Upload ledger files and instantly identify statutory exceptions across Sections 40A(3), 40(a)(ia), 269SS, 269ST, and corresponding Income Tax compliance provisions.
            </p>

            <div className="flex flex-col sm:flex-row gap-4 justify-center lg:justify-start pt-2">
              <Link to="/upload">
                <Button size="lg" className="bg-white text-primary hover:bg-white/90 font-black uppercase tracking-widest text-xs px-8 h-12 shadow-xl rounded-xl">
                  Start Compliance Review
                  <ArrowRight className="ml-2 w-4 h-4" />
                </Button>
              </Link>
            </div>

            {/* 🛡️ STATUTORY TRUST INDICATORS */}
            <div className="pt-6 grid grid-cols-2 gap-y-3 gap-x-4 max-w-md mx-auto lg:mx-0 border-t border-white/10 text-left">
              {[
                "Designed for Form 3CD Workflows",
                "Built for Indian Chartered Accountants",
                "Structured for Income Tax Act Compliance",
                "Encrypted Client Ledger Handling"
              ].map((trustText, i) => (
                <div key={i} className="flex items-center gap-2 text-white/70 text-[11px] font-bold uppercase tracking-tight">
                  <CheckCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  {trustText}
                </div>
              ))}
            </div>
          </div>

          {/* Right Visual Column */}
<div className="lg:col-span-6 relative hidden lg:flex justify-center">
  <div className="relative w-full max-w-[620px]">

    {/* Glow */}
    <div className="absolute -top-10 -left-10 w-72 h-72 bg-white/10 rounded-full blur-3xl" />

    {/* Main Visual Card */}
    <div className="relative bg-white/95 backdrop-blur-xl rounded-3xl shadow-[0_25px_60px_rgba(0,0,0,0.35)] border border-white/20 overflow-hidden">

      {/* Top Bar */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
        <div>
          <p className="text-[10px] font-black tracking-[0.2em] uppercase text-primary">
            Assist-CA Platform
          </p>

          <h3 className="text-lg font-bold text-slate-900 mt-1">
            Smart Statutory Audit Workspace
          </h3>
        </div>

        <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-100">
          <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-[10px] font-bold text-emerald-700 uppercase">
            Live Analysis
          </span>
        </div>
      </div>

      {/* Image Preview */}
      <div className="p-4 bg-slate-100">
        <img
          src="/screenshots/dashboard1.png"
          alt="Assist-CA Dashboard"
          className="w-full rounded-2xl border border-slate-200 shadow-xl"
        />
      </div>

      {/* Bottom Stats */}
      <div className="grid grid-cols-3 border-t border-slate-100">
        <div className="p-5 text-center">
          <p className="text-2xl font-black text-slate-900">40A(3)</p>
          <p className="text-[10px] uppercase font-bold tracking-wider text-slate-500 mt-1">
            Cash Review
          </p>
        </div>

        <div className="p-5 text-center border-x border-slate-100">
          <p className="text-2xl font-black text-slate-900">269ST</p>
          <p className="text-[10px] uppercase font-bold tracking-wider text-slate-500 mt-1">
            Receipt Tracking
          </p>
        </div>

        <div className="p-5 text-center">
          <p className="text-2xl font-black text-slate-900">3CD</p>
          <p className="text-[10px] uppercase font-bold tracking-wider text-slate-500 mt-1">
            Reporting Ready
          </p>
        </div>
      </div>
    </div>
  </div>
</div>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;