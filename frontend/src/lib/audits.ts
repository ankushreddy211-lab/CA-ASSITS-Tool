import axios from "axios";

/* =====================================
   CONFIG
===================================== */
const API_BASE_URL = "http://localhost:8000"; 

const api = axios.create({
  baseURL: API_BASE_URL,
});

/* =====================================
    STATUTORY CODE MAPPER (INTERNAL)
===================================== */
const NORMALIZE_MAP: Record<string, string> = {
  'SEC_40_A_IA_TDS_DOMESTIC': 'SEC_40_A_IA',
  'SEC_40A_3_CASH': 'SEC_40A3',
  'SEC_269ST_RECEIPT': 'SEC_269ST',
  'SEC_269SS_LOAN': 'SEC_269SS',
  'SEC_269T_REPAYMENT': 'SEC_269T'
};

/* =====================================
    TYPES (UPDATED)
===================================== */
export type LedgerType = "INCOME" | "EXPENSE" | "ASSET" | "LIABILITY" | "UNMAPPED";

export interface LedgerMapping {
  ledger_name: string;
  statutory_category: string;
  ledger_type: LedgerType; 
  is_capital_item: boolean;
  is_related_party: boolean;
  related_party_type?: string | null; 
  is_6dd_exempt: boolean;             
  is_43b_item: boolean;               
  msme_category: string | null;       
}

export interface UploadInitResponse {
  reportId: string;
  ledgers: string[];
}

export interface AuditMetrics {
  report_id: string;
  total_inflow: number;
  total_outflow: number;
  violation_count: number;
  critical_violations: number;
  total_violation_amount: number;
  potential_penalty: number;
  potential_disallowance: number;
  risk_score: number;
  status: string;
  updated_at: string;
}

/* =====================================
    AUDIT SERVICE
===================================== */
export const auditService = {
  /* -------- Upload Ledger -------- */
  uploadLedger: async (file: File): Promise<UploadInitResponse> => {
    const formData = new FormData();
    formData.append("file", file);
    const res = await api.post("/audit/upload-init", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return {
      reportId: res.data.report_id,
      ledgers: res.data.ledgers || [],
    };
  },

  /* -------- Confirm Mappings (Hardened) -------- */
  confirmMappings: async (reportId: string, mappings: LedgerMapping[]) => {
    const cleanedMappings = mappings.map(m => ({
      ...m,
      statutory_category: NORMALIZE_MAP[m.statutory_category] || m.statutory_category
    }));

    const payload = {
      report_id: reportId,
      mappings: cleanedMappings
    };

    const res = await api.post(`/audit/${reportId}/confirm-mappings`, payload);
    return res.data;
  },

  /* -------- Get Historical Mappings -------- */
  getMappings: async (reportId: string): Promise<LedgerMapping[]> => {
    const res = await api.get(`/audit/${reportId}/mappings`);
    return res.data || []; 
  },

  /* -------- Fetch Metrics -------- */
  getMetrics: async (reportId: string): Promise<AuditMetrics> => {
    const res = await api.get(`/audit/${reportId}/metrics`);
    return res.data;
  },

  /* -------- Export Report (Python Backend) -------- */
  exportReport: async (violations: any[], stats: any, format: 'excel' | 'pdf' | 'pdf-memo') => {
    try {
      const mappedFindings = violations.map(v => ({
        voucher_date: v.voucher_date || v.date || 'N/A', 
        section: v.section,
        party_name: v.party_name || v.ledger_name || 'General Ledger Entry',
        amount: v.amount,           
        tax_impact: v.tax_impact,   
        exposure_type: v.finding_type || 'Violation',
        verification_status: v.verification_status,
        statutory_reasoning: v.statutory_reasoning
      }));

      const res = await api.post(`/audit/export/${format}`, {
        findings_data: mappedFindings,
        metadata_data: {
          filename: stats.filename,
          total_turnover: stats.rawTurnover || stats.total_turnover || 0,
          disallowance_estimate: stats.taxExposure || stats.disallowance_estimate || 0,
          penalty_exposure: stats.penaltyTotal || stats.penalty_exposure || 0
        }
      }, { 
        responseType: 'blob' 
      });

      const contentDisposition = res.headers['content-disposition'];
      let filename = `Audit_Report_${new Date().getTime()}.${format === 'excel' ? 'xlsx' : 'pdf'}`;
      
      if (contentDisposition && contentDisposition.includes('filename=')) {
        filename = contentDisposition.split('filename=')[1].replace(/["']/g, '');
      }

      let mimeType = 'application/pdf';
      if (format === 'excel') {
        mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      }

      const blob = new Blob([res.data], { type: mimeType });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename);
      
      document.body.appendChild(link);
      link.click();
      
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      
    } catch (error) {
      console.error(`❌ Export Error Engine Failure (${format}):`, error);
      throw error;
    }
  },
};

/* =====================================
   INTERCEPTORS (For Debugging 422s)
===================================== */
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 422) {
      console.error("❌ OAS Validation Error Detail:", error.response.data.detail);
    }
    throw error;
  },
);