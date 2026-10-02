import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Users,
  FileText,
  Clock,
  CheckCircle2,
  Plus,
  TrendingUp,
  Search,
  Building2,
  FileSpreadsheet,
  Activity,
  ArrowRight
} from "lucide-react";
import Layout from "@/components/layout/Layout";
import api from "@/lib/api";

const StatCard = ({ title, value, icon: Icon, type, subtitle, loading }: any) => (
  <Card className="p-5 border-l-4 border-l-transparent hover:border-l-primary group bg-white shadow-sm hover:shadow-md transition-all rounded-2xl">
    <div className="flex items-start justify-between">
      <div className="space-y-1">
        <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">{title}</p>
        {loading ? (
          <div className="h-8 w-16 bg-slate-100 animate-pulse rounded-md" />
        ) : (
          <p className="text-2xl font-black tracking-tight text-slate-900">{value}</p>
        )}
        <div className={`text-[9px] font-black uppercase tracking-wide ${
          type === 'positive' ? 'text-emerald-600' : type === 'neutral' ? 'text-blue-600' : type === 'warning' ? 'text-amber-600' : 'text-slate-500'
        }`}>
          {subtitle}
        </div>
      </div>
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
        type === 'positive' ? 'bg-emerald-50 text-emerald-600' : 
        type === 'warning' ? 'bg-amber-50 text-amber-600' : 
        'bg-primary/10 text-primary'
      }`}>
        <Icon className="w-5 h-5" />
      </div>
    </div>
  </Card>
);

const Dashboard = () => {
  const navigate = useNavigate();

  const { data, isLoading: loading } = useQuery({
    queryKey: ['dashboardData'],
    queryFn: async () => {
      const [statsData, auditsData, clientsData, pendingData, activityData] = await Promise.all([
        api.get("/dashboard/stats"),
        api.get("/dashboard/recent-audits"),
        api.get("/dashboard/recent-clients"),
        api.get("/dashboard/pending-work"),
        api.get("/dashboard/activity")
      ]);
      
      return {
        stats: statsData.data,
        recentAudits: auditsData.data,
        recentClients: clientsData.data,
        pendingWork: pendingData.data,
        activity: activityData.data
      };
    },
    refetchInterval: 10000, // Sync every 10 seconds
    refetchOnWindowFocus: true
  });

  const stats = data?.stats || { total_clients: 0, total_audits: 0, draft_audits: 0, completed_audits: 0 };
  const recentAudits = data?.recentAudits || [];
  const recentClients = data?.recentClients || [];
  const pendingWork = data?.pendingWork || [];
  const activity = data?.activity || [];

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "N/A";
    return new Date(dateStr).toLocaleDateString('en-IN', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'completed':
      case 'ready':
      case 'exported':
        return <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded text-[9px] font-black uppercase">Completed</span>;
      case 'queued':
      case 'scanning':
      case 'processing':
        return <span className="bg-amber-50 text-amber-700 border border-amber-200 px-2 py-0.5 rounded text-[9px] font-black uppercase">Processing</span>;
      case 'awaiting_mapping':
        return <span className="bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded text-[9px] font-black uppercase">Needs Mapping</span>;
      default:
        return <span className="bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 rounded text-[9px] font-black uppercase">Draft</span>;
    }
  };

  return (
    <Layout>
      <div className="py-8 bg-slate-50/50 min-h-screen">
        <div className="container mx-auto px-4 max-w-7xl">
          
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
            <div className="space-y-1">
              <div className="flex items-center gap-3">
                <div className="bg-slate-900 p-2.5 rounded-2xl shadow-xl">
                  <Building2 className="w-6 h-6 text-primary" />
                </div>
                <h1 className="text-4xl font-black uppercase tracking-tighter italic text-slate-900">Firm Overview</h1>
              </div>
              <p className="text-muted-foreground text-[10px] font-bold uppercase tracking-widest pl-1 mt-2">
                AssistCA Audit Command Center
              </p>
            </div>

            <div className="flex gap-3">
              <Link to="/clients">
                <Button variant="outline" className="font-black text-[10px] h-11 px-5 border-2 rounded-2xl bg-white shadow-sm hover:border-primary transition-all">
                  <Users className="w-3.5 h-3.5 mr-2" /> CLIENT DIRECTORY
                </Button>
              </Link>
              <Link to="/upload">
                <Button variant="default" className="bg-[#4318FF] hover:bg-[#3311CC] shadow-md shadow-[#4318FF]/20 rounded-xl px-6 font-semibold h-11">
                  <Plus className="w-4 h-4 mr-2" /> NEW AUDIT ENGAGEMENT
                </Button>
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <StatCard title="Total Clients" value={stats.total_clients} loading={loading} icon={Users} type="neutral" subtitle="Active Profiles" />
            <StatCard title="Total Audits" value={stats.total_audits} loading={loading} icon={FileText} type="neutral" subtitle="All Engagements" />
            <StatCard title="Draft Audits" value={stats.draft_audits} loading={loading} icon={Clock} type="warning" subtitle="In Progress" />
            <StatCard title="Completed" value={stats.completed_audits} loading={loading} icon={CheckCircle2} type="positive" subtitle="Ready for Export" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
            {/* Quick Actions Panel */}
            <Card className="col-span-1 border-none shadow-xl shadow-slate-200/50 rounded-[2rem] bg-gradient-to-br from-slate-900 to-slate-800 text-white overflow-hidden p-6 relative">
              <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
                <Activity className="w-32 h-32" />
              </div>
              <h2 className="text-lg font-black uppercase italic mb-6 tracking-wide text-slate-100 flex items-center gap-2">
                Quick Actions
              </h2>
              <div className="space-y-3 relative z-10">
                <Button variant="secondary" className="w-full justify-start h-12 bg-white/10 hover:bg-white/20 text-white border-none rounded-xl font-bold" onClick={() => navigate('/clients')}>
                  <Users className="w-4 h-4 mr-3 text-blue-400" /> Onboard New Client
                </Button>
                <Button variant="secondary" className="w-full justify-start h-12 bg-white/10 hover:bg-white/20 text-white border-none rounded-xl font-bold" onClick={() => navigate('/upload')}>
                  <FileSpreadsheet className="w-4 h-4 mr-3 text-emerald-400" /> Upload Audit Ledger
                </Button>
                <Button variant="secondary" className="w-full justify-start h-12 bg-white/10 hover:bg-white/20 text-white border-none rounded-xl font-bold" onClick={() => navigate('/reconciliation/new')}>
                  <TrendingUp className="w-4 h-4 mr-3 text-amber-400" /> Run Bank Reconciliation
                </Button>
              </div>
            </Card>

            {/* Pending Work Panel */}
            <Card className="col-span-1 lg:col-span-2 border-none shadow-xl shadow-slate-200/50 rounded-[2rem] bg-white overflow-hidden">
              <div className="p-6 border-b border-slate-50 flex items-center justify-between">
                <h2 className="text-lg font-black uppercase italic text-slate-800 flex items-center gap-2">
                  <Clock className="w-5 h-5 text-amber-500" /> Pending Work Queue
                </h2>
              </div>
              <div className="p-0">
                {loading ? (
                  <div className="p-8 text-center text-slate-400 text-sm">Loading queue...</div>
                ) : pendingWork.length > 0 ? (
                  <Table>
                    <TableHeader className="bg-slate-50/50">
                      <TableRow className="border-none">
                        <TableHead className="text-[10px] font-black uppercase px-6">Client / Audit</TableHead>
                        <TableHead className="text-[10px] font-black uppercase">Stage</TableHead>
                        <TableHead className="text-[10px] font-black uppercase">Last Updated</TableHead>
                        <TableHead className="text-[10px] font-black uppercase text-right px-6">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {pendingWork.map((work) => (
                        <TableRow key={work.id} className="border-b border-slate-50 group hover:bg-slate-50/50">
                          <TableCell className="px-6 py-3">
                            <div className="font-bold text-sm text-slate-800 truncate max-w-[200px]">{work.clients?.name}</div>
                            <div className="text-[10px] text-slate-400 font-mono">{work.filename}</div>
                          </TableCell>
                          <TableCell>{getStatusBadge(work.status)}</TableCell>
                          <TableCell className="text-xs text-slate-500">{formatDate(work.updated_at)}</TableCell>
                          <TableCell className="text-right px-6">
                            <Button size="sm" variant="ghost" className="text-primary font-bold text-[10px] uppercase h-8 hover:bg-primary/10" onClick={() => {
                              if (work.status === 'awaiting_mapping') navigate(`/ledger-mapping`);
                              else if (work.status === 'scanning' || work.status === 'processing') navigate(`/audit-results/${work.id}`);
                              else navigate(`/audit-results/${work.id}`);
                            }}>
                              Continue <ArrowRight className="w-3 h-3 ml-1" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <div className="p-8 text-center">
                    <p className="text-slate-400 text-sm font-bold">No pending work!</p>
                    <p className="text-xs text-slate-400 mt-1">All your ongoing audits are completed.</p>
                  </div>
                )}
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
            {/* Recent Audits */}
            <Card className="border-none shadow-xl shadow-slate-200/50 rounded-[2rem] bg-white overflow-hidden">
              <div className="p-6 border-b border-slate-50 flex items-center justify-between">
                <h2 className="text-lg font-black uppercase italic text-slate-800 flex items-center gap-2">
                  <FileText className="w-5 h-5 text-primary" /> Recent Audits
                </h2>
              </div>
              <div className="p-0">
                {loading ? (
                  <div className="p-8 text-center text-slate-400 text-sm">Loading audits...</div>
                ) : recentAudits.length > 0 ? (
                  <Table>
                    <TableHeader className="bg-slate-50/50">
                      <TableRow className="border-none">
                        <TableHead className="text-[10px] font-black uppercase px-6">Client / Type</TableHead>
                        <TableHead className="text-[10px] font-black uppercase">FY</TableHead>
                        <TableHead className="text-[10px] font-black uppercase">Status</TableHead>
                        <TableHead className="text-[10px] font-black uppercase text-right px-6"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {recentAudits.map((audit) => (
                        <TableRow key={audit.id} className="border-b border-slate-50 group hover:bg-slate-50/50 cursor-pointer" onClick={() => {
                              if (audit.status === 'awaiting_mapping') navigate(`/ledger-mapping`);
                              else if (audit.status === 'scanning' || audit.status === 'processing') navigate(`/audit-results/${audit.id}`);
                              else navigate(`/audit-results/${audit.id}`);
                        }}>
                          <TableCell className="px-6 py-3">
                            <div className="font-bold text-sm text-slate-800">{audit.clients?.name}</div>
                            <div className="text-[10px] text-slate-400 font-mono uppercase">{audit.audit_type || 'General'}</div>
                          </TableCell>
                          <TableCell className="text-xs font-mono font-bold text-slate-600">{audit.financial_year}</TableCell>
                          <TableCell>{getStatusBadge(audit.status)}</TableCell>
                          <TableCell className="text-right px-6">
                            <Button size="icon" variant="ghost" className="h-8 w-8 rounded-full">
                              <ArrowRight className="w-4 h-4 text-slate-400" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <div className="p-8 text-center">
                    <p className="text-slate-400 text-sm font-bold">No recent audits</p>
                  </div>
                )}
              </div>
            </Card>

            {/* Recent Clients */}
            <Card className="border-none shadow-xl shadow-slate-200/50 rounded-[2rem] bg-white overflow-hidden">
              <div className="p-6 border-b border-slate-50 flex items-center justify-between">
                <h2 className="text-lg font-black uppercase italic text-slate-800 flex items-center gap-2">
                  <Users className="w-5 h-5 text-primary" /> Recent Clients
                </h2>
                <Link to="/clients" className="text-[10px] font-bold text-primary uppercase hover:underline">View All</Link>
              </div>
              <div className="p-0">
                {loading ? (
                  <div className="p-8 text-center text-slate-400 text-sm">Loading clients...</div>
                ) : recentClients.length > 0 ? (
                  <Table>
                    <TableHeader className="bg-slate-50/50">
                      <TableRow className="border-none">
                        <TableHead className="text-[10px] font-black uppercase px-6">Client Name</TableHead>
                        <TableHead className="text-[10px] font-black uppercase">PAN</TableHead>
                        <TableHead className="text-[10px] font-black uppercase">Audits</TableHead>
                        <TableHead className="text-[10px] font-black uppercase text-right px-6"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {recentClients.map((client) => (
                        <TableRow key={client.id} className="border-b border-slate-50 group hover:bg-slate-50/50 cursor-pointer" onClick={() => navigate(`/clients/${client.id}`)}>
                          <TableCell className="px-6 py-3">
                            <div className="font-bold text-sm text-slate-800">{client.name}</div>
                            <div className="text-[10px] text-slate-400 font-mono uppercase">{client.entity_type}</div>
                          </TableCell>
                          <TableCell className="text-xs font-mono font-bold text-slate-600">{client.pan_number}</TableCell>
                          <TableCell className="text-xs font-bold text-slate-600">
                            <span className="bg-slate-100 px-2 py-0.5 rounded-full">{client.audit_count}</span>
                          </TableCell>
                          <TableCell className="text-right px-6">
                            <Button size="icon" variant="ghost" className="h-8 w-8 rounded-full">
                              <ArrowRight className="w-4 h-4 text-slate-400" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <div className="p-8 text-center">
                    <p className="text-slate-400 text-sm font-bold">No clients onboarded</p>
                  </div>
                )}
              </div>
            </Card>
          </div>
          
        </div>
      </div>
    </Layout>
  );
};

export default Dashboard;