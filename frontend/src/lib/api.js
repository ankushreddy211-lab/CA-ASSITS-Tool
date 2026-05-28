export const getAuditSummary = async () => {
  const { data, error } = await supabase
    .from('audits')
    .select('turnover, flags, report_count')
    .eq('user_id', current_user_id);
    
  if (error) return { turnover: "₹0", flags: "0", packs: "0" };
  return data;
};