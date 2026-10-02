import api from "./api";
import { supabase } from "./supabase";

/* =========================================================================
   TYPES & SCHEMAS (SYNCHRONIZED WITH BACKEND PIPELINE ENGINE)
========================================================================= */
export type LedgerType = 
  | "INCOME" 
  | "EXPENSE" 
  | "ASSET" 
  | "LIABILITY" 
  | "REVENUE" 
  | "EMPLOYEE_BENEFIT_LIABILITY" 
  | "UNMAPPED";

export type IngestionLedgerType = LedgerType;

export type MatchingSectionValue = 
  | "SEC_40A_3"
  | "SEC_40A_3A"
  | "SEC_269ST"
  | "SEC_269SS"
  | "SEC_269T"
  | "SEC_40_A_IA"
  | "SEC_43B"
  | "SEC_36_1_VA"
  | "GENERAL";

export interface LedgerMapping {
  ledger_id: string; 
  ledger_name: string;
  statutory_category: string;
  statutory_subcategory: string;
  ledger_type: LedgerType;
  is_capital_item: boolean;
  is_6dd_exempt: boolean;
  rule_6dd_clause: string | null;
  is_related_party: boolean;
  related_party_type: string | null;
  is_43b_item: boolean;
  contribution_type: "EMPLOYEE_CONTRIBUTION" | "EMPLOYER_CONTRIBUTION" | null;
  fund_type: "PF" | "ESI" | null;
  contribution_month: string | null;
  deposit_date: string | null;
  actual_discharge_date: string | null;
  actual_tds_deposit_date: string | null;
  section_139_1_due_date: string | null;
  employee_contribution_amount: number | null;
  related_party_excess: number;
  auditor_assessment?: {
    relatedPartyCategory?: string;
    relationshipDescription?: string;
    natureOfTransaction?: string;
    amountConsideredExcessive?: number;
    professionalJustification?: string;
    supportingEvidence?: string;
  };
  rule_inputs?: any;
}

export interface FinalMappingPayloadItem extends LedgerMapping {
  mapped_at?: string;
  banking_txn_date?: string | null;
  banking_txn_amount?: number;
  banking_counterparty_name?: string | null;
  banking_payment_mode?: string;
}

export interface IngestionManifest {
  report_id: string;
  client_id: string;
  financial_year: string;
  audit_type: string;
  source_file: string;
  source_hash: string;
  source_format: string;
  adapter: string;
  adapter_version: string;
  detected_period?: string;
  detected_currency?: string;
  record_count: number;
  accepted_count: number;
  rejected_count: number;
  warning_count: number;
  validation_status: string;
  provenance: string;
}

export interface AuditMetrics {
  id: string;
  report_id: string;
  total_high_risk_cash: number;
  total_disallowance: number;
  total_penalty_exposure: number;
  updated_at: string;
}

/* =========================================================================
   AUDIT INTERFACE SERVICE LAYER
========================================================================= */
export const auditService = {
  
  uploadSourceData: async (file: File, clientContext: { clientId: string, fy: string, type: string }, onProgress?: (percent: number) => void): Promise<IngestionManifest> => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("client_id", clientContext.clientId);
    formData.append("financial_year", clientContext.fy);
    formData.append("audit_type", clientContext.type);
    
    const res = await api.post("/audit/upload-init", formData, {
      headers: { "Content-Type": "multipart/form-data" },
      onUploadProgress: (progressEvent) => {
        if (onProgress && progressEvent.total) {
          const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          onProgress(percent);
        }
      },
    });
    
    return res.data;
  },

  startIngestion: async (reportId: string): Promise<any> => {
    const res = await api.post(`/audit/${reportId}/start-ingestion`);
    return res.data;
  },

  getUniqueLedgers: async (reportId: string): Promise<string[]> => {
    const res = await api.get(`/audit/${reportId}/unique-ledgers`);
    return res.data || [];
  },

  confirmMappings: async (reportId: string, mappings: LedgerMapping[]): Promise<any> => {
    const payload = {
      report_id: reportId,
      mappings: mappings.map((m) => ({
        ...m,
        ledger_id: m.ledger_id,
        ledger_name: m.ledger_name,
        statutory_category: m.statutory_category,
      }))
    };

    const res = await api.post(`/audit/${reportId}/confirm-mappings`, payload);
    return res.data;
  },

  getMappings: async (reportId: string): Promise<LedgerMapping[]> => {
    const res = await api.get(`/audit/${reportId}/mappings`);
    return res.data || [];
  },

  getMetrics: async (reportId: string): Promise<AuditMetrics> => {
    const res = await api.get(`/audit/${reportId}/metrics`);
    return res.data;
  },

  getLedgerSamples: async (reportId: string, ledgerName: string): Promise<any[]> => {
    const res = await api.get(`/audit/${reportId}/ledger-samples`, {
      params: { ledger_name: ledgerName },
    });
    return res.data || [];
  },

  upsertDraftState: async (reportId: string, draftMappings: Partial<LedgerMapping>[]): Promise<void> => {
    await api.post(`/audit/${reportId}/draft-mappings`, { mappings: draftMappings });
  },

  exportReport: async (violations: any[], stats: any, format: 'excel' | 'pdf' | 'pdf-memo'): Promise<void> => {
    try {
      const mappedFindings = violations.map(v => ({
        id: v.id,
        section: v.section,
        amount: v.amount,
        tax_impact: v.tax_impact,
        severity: v.severity,
        confidence: v.confidence || "AUDITOR_CLASSIFIED",
        party_name: v.party_name || v.ledger_name || 'General Entry Row Link',
        verification_status: v.verification_status || 'pending',
        auditor_remarks: v.auditor_remarks || '',
        voucher_date: v.voucher_date || 'N/A',
        statutory_reasoning: v.statutory_reasoning,
        finding_type: v.finding_type || 'DISALLOWANCE',
        supporting_metadata: v.supporting_metadata || null
      }));

      const payload = {
        findings_data: mappedFindings,
        metadata_data: {
          filename: stats.filename || 'Audit_Working_Papers',
          total_turnover: stats.rawTurnover || 0,
          disallowance_estimate: stats.taxExposure || 0,
          penalty_exposure: stats.penaltyTotal || 0
        }
      };

      const endpoint = format === 'pdf-memo' ? 'pdf-memo' : format;
      const res = await api.post(`/audit/export/${endpoint}`, payload, { 
        responseType: 'blob' 
      });

      const contentDisposition = res.headers['content-disposition'];
      let derivedFilename = `Audit_Report_${new Date().getTime()}.${format === 'excel' ? 'xlsx' : 'pdf'}`;
      
      if (contentDisposition && contentDisposition.includes('filename=')) {
        derivedFilename = contentDisposition.split('filename=')[1].replace(/["']/g, '');
      }

      const mimeType = format === 'excel' 
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' 
        : 'application/pdf';

      const blob = new Blob([res.data], { type: mimeType });
      const downloadUrl = window.URL.createObjectURL(blob);
      const anchorElement = document.createElement('a');
      
      anchorElement.href = downloadUrl;
      anchorElement.setAttribute('download', derivedFilename);
      
      document.body.appendChild(anchorElement);
      anchorElement.click();
      
      document.body.removeChild(anchorElement);
      window.URL.revokeObjectURL(downloadUrl);
      
    } catch (error) {
      console.error(`Export failed [Format: ${format}]:`, error);
      throw error;
    }
  },

  // PHASE-1 MARKET LAUNCH: Tally XML Ingestion
  uploadTallyXml: async (file: File, engagementId: string, clientContext?: { clientId: string, fy: string, ay: string, type: string }): Promise<any> => {
    // Note: Tally XML import creates the reportId server-side in the backend flow.
    // To properly support the new Client MVP, the Python backend for Tally needs this metadata as well.
    // We will just pass the engagementId to storage, but in a full implementation we'd pass the clientContext to the backend.
    // 1. Upload to Supabase Storage
    const storagePath = `tally_imports/${engagementId}/${Date.now()}_${file.name}`;
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('audit_vault')
      .upload(storagePath, file);
      
    if (uploadError) {
      throw new Error(uploadError.message);
    }

    // 2. Ping Backend
    const res = await api.post(`/api/tally/process-storage`, {
      report_id: engagementId,
      storage_path: uploadData.path,
      file_name: file.name,
      client_id: clientContext?.clientId
    });
    return res.data;
  },


  // PHASE-2: Bank Reconciliation
  uploadBankStatement: async (file: File, engagementId: string, bankAccountId: string): Promise<any> => {
    // 1. Upload to Supabase Storage
    const storagePath = `bank_statements/${engagementId}/${Date.now()}_${file.name}`;
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('audit_vault')
      .upload(storagePath, file);
      
    if (uploadError) {
      throw new Error(uploadError.message);
    }

    // 2. Ping Backend
    const res = await api.post(`/bank/process-storage`, {
      report_id: engagementId,
      storage_path: uploadData.path,
      file_name: file.name
    }, {
      params: { bank_account_id: bankAccountId }
    });
    return res.data;
  },

  triggerReconciliation: async (engagementId: string): Promise<any> => {
    const res = await api.post(`/reconciliation/match`, null, {
      params: { report_id: engagementId }
    });
    return res.data;
  },

  advanceWorkflow: async (reportId: string, payload: { target_state: string, action_meta?: { module: string, status: string, reason?: string } }): Promise<any> => {
    const res = await api.post(`/audit/${reportId}/advance-workflow`, payload);
    return res.data;
  },

  // PHASE-4: Audit Evidence Vault
  uploadEvidence: async (file: File, payload: { violation_id?: string; match_id?: string; document_type?: string; user_id?: string }): Promise<any> => {
    const formData = new FormData();
    formData.append("file", file);
    if (payload.violation_id) formData.append("violation_id", payload.violation_id);
    if (payload.match_id) formData.append("match_id", payload.match_id);
    if (payload.document_type) formData.append("document_type", payload.document_type);
    if (payload.user_id) formData.append("user_id", payload.user_id);
    
    const res = await api.post(`/evidence/upload`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return res.data;
  }
};
