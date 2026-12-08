import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

export const useDashboardData = (reportId: string | null) => {
  return useQuery({
    queryKey: ['dashboardData', reportId],
    queryFn: async () => {
      if (!reportId) throw new Error("No report ID provided");

      const [reportRes, violationRes, metricsRes, executionsRes] = await Promise.all([
        supabase.from('audit_reports').select('*').eq('id', reportId).maybeSingle(),
        supabase.from('audit_violations').select('*').eq('report_id', reportId).order('amount', { ascending: false }).limit(200),
        supabase.from('audit_metrics_snapshots').select('*').eq('report_id', reportId).order('created_at', { ascending: false }).limit(1).maybeSingle(),
        supabase.auth.getSession().then(({ data: { session } }) => 
          fetch(`${import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'}/audit/${reportId}/rule-executions`, {
            headers: session?.access_token ? { 'Authorization': `Bearer ${session.access_token}` } : {}
          }).then(res => res.ok ? res.json() : null).catch(() => null)
        )
      ]);

      if (reportRes.error) throw reportRes.error;
      if (violationRes.error) throw violationRes.error;
      if (metricsRes.error) throw metricsRes.error;

      return {
        report: reportRes.data,
        violations: violationRes.data || [],
        metrics: metricsRes.data,
        ruleExecutions: executionsRes
      };
    },
    enabled: !!reportId,
    // Automatically poll every 3 seconds if the report is currently processing/scanning
    refetchInterval: (query) => {
      const status = query.state?.data?.report?.status;
      if (status === 'scanning' || status === 'processing') {
        return 3000;
      }
      return false; // Stop polling
    },
    refetchOnWindowFocus: true,
  });
};
