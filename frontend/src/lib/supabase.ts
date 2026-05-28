import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.error("Supabase environment variables are missing. Please check your .env file.");
}

// 1. Initialize the Client
export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// 2. Auth Utilities
export const getCurrentUser = async () => {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error) return null;
  return user;
};

export const signOut = async () => {
  const { error } = await supabase.auth.signOut();
  return { error };
};

// 3. Audit Specific Utilities (Statutory Brain Integration)
export const auditData = {
  // Fetch all previous audit reports for the dashboard
  getReports: async () => {
    const { data, error } = await supabase
      .from('audit_reports')
      .select('*')
      .order('created_at', { ascending: false });
    return { data, error };
  },

  // Upload a ledger file to Supabase Storage
  uploadLedger: async (file: File, userId: string) => {
    const filePath = `${userId}/${Date.now()}_${file.name}`;
    const { data, error } = await supabase.storage
      .from('ledgers')
      .upload(filePath, file);
    
    return { data, error, filePath };
  },

  // Log a flagged transaction (e.g., Sec 269ST breach)
  logViolation: async (violation: { 
    client_name: string, 
    section: string, 
    amount: number, 
    status: 'pending' | 'reviewed' 
  }) => {
    const { data, error } = await supabase
      .from('audit_violations')
      .insert([violation]);
    return { data, error };
  }
};