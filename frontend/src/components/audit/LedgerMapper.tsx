import React, { useState, useMemo, useEffect, useDeferredValue, useCallback, memo } from 'react';
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  Search, Loader2, AlertCircle, Building2, CheckCircle2,
  Database, Lock, AlertTriangle, ArrowRight, Calendar,
  Briefcase, FileText, Eye, X, FileSpreadsheet, Layers
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useVirtualizer } from '@tanstack/react-virtual';

// SSoT Data Contract Interface Imports
import { auditService, FinalMappingPayloadItem, IngestionLedgerType, MatchingSectionValue } from "@/lib/audits";

// =========================================================================
// 1. IMMUTABLE COMPLIANCE DEFINITIONS & CONFIGURATION
// =========================================================================

const SYSTEM_CONFIG = {
  PF_DUE_DAY: 15,
  ESI_DUE_DAY: 15,
};

export const TDS_CATEGORIES = [
  'SEC_40_A_IA_194C', 'SEC_40_A_IA_194J', 'SEC_40_A_IA_194H',
  'SEC_40_A_IA_194I', 'SEC_40_A_IA_194A', 'SEC_40_A_IA_194Q'
] as const;

export const WELFARE_CATEGORIES = [
  '36_1_VA_PF_EMPLOYEE', '36_1_VA_ESI_EMPLOYEE'
] as const;

export const SEC_43B_CATEGORIES = [
  '43B_GST_OUTPUT', '43B_GST_RCM', '43B_GST_INTEREST', '43B_GST_LATE_FEE',
  '43B_PF_EMPLOYER', '43B_ESI_EMPLOYER', '43B_BONUS', '43B_INTEREST',
  '43B_LEAVE_ENCASHMENT', '43B_PROFESSIONAL_TAX', '43B_OTHER', 'SEC_43B_H_MSME_VENDOR'
] as const;

export const CASH_CAPPING_CATEGORIES = [
  'SEC_40A3', 'SEC_40A3A',
  'SEC_269SS', 'SEC_269ST', 'SEC_269T'
] as const;

export type StatutoryCategory =
  | 'UNMAPPED'
  | 'NONE'
  | typeof SEC_43B_CATEGORIES[number]
  | 'SEC_40A2B'
  | typeof CASH_CAPPING_CATEGORIES[number]
  | typeof TDS_CATEGORIES[number]
  | typeof WELFARE_CATEGORIES[number];

export interface UnifiedLedgerStructure {
  ledger_id: string;
  ledger_name: string;
  closing_balance?: number;
}

interface AuditRuleDefinition {
  value: StatutoryCategory;
  clause: string;
  label: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  logicSummary: string;
}

// 🚀 FIXED: Aligned values strictly with backend RULES_REGISTRY
const STATUTORY_RULES_REGISTRY: AuditRuleDefinition[] = [
  { value: 'NONE', clause: 'N/A', label: 'General Business Account (No Exceptions)', severity: 'LOW', logicSummary: "Standard account clear of structural tax disallowances." },
  { value: 'SEC_40A3', clause: 'Clause 21(d)', label: 'Current Year Cash Expenses > 10k (Sec. 40A(3))', severity: 'HIGH', logicSummary: "Analyzed automatically using uploaded voucher amounts and payment modes." },
  { value: 'SEC_40A3A', clause: 'Clause 21(d)', label: 'Cash Payment Against Prior Accrued Liabilities (Sec. 40A(3A))', severity: 'HIGH', logicSummary: "Evaluates cash sequences liquidating older liabilities using uploaded historical entries." },
  { value: 'SEC_40_A_IA_194C', clause: 'Clause 21(b)', label: 'TDS Default - Contractors (Sec. 194C)', severity: 'HIGH', logicSummary: "Triggers automatic 30% flat disallowance if TDS Deducted toggle is set to NO." },
  { value: 'SEC_40_A_IA_194J', clause: 'Clause 21(b)', label: 'TDS Default - Professional/Technical (Sec. 194J)', severity: 'HIGH', logicSummary: "Withholding check. Triggers automatic 30% profit add-back if toggle is NO." },
  { value: 'SEC_40_A_IA_194H', clause: 'Clause 21(b)', label: 'TDS Default - Commission/Brokerage (Sec. 194H)', severity: 'HIGH', logicSummary: "Domestic sales commission verification track." },
  { value: 'SEC_40_A_IA_194I', clause: 'Clause 21(b)', label: 'TDS Default - Rent Layout Entries (Sec. 194I)', severity: 'HIGH', logicSummary: "Validates rental expense lines for appropriate withholding tax application." },
  { value: 'SEC_40_A_IA_194A', clause: 'Clause 21(b)', label: 'TDS Default - Interest Outflows (Sec. 194A)', severity: 'HIGH', logicSummary: "Monitors non-banking interest line items for tax retention entries." },
  { value: 'SEC_40_A_IA_194Q', clause: 'Clause 21(b)', label: 'TDS Default - High-Value Purchases (Sec. 194Q)', severity: 'HIGH', logicSummary: "Monitors large material procurements for withholding applicability." },
  { value: 'SEC_40A2B', clause: 'Clause 23', label: 'Payments to Specified Related Parties (Sec. 40A(2)(b))', severity: 'MEDIUM', logicSummary: "Isolates relative or group transfers. Compares costs against fair market metrics." },
  { value: '36_1_VA_PF_EMPLOYEE', clause: 'Clause 20(b)', label: 'PF Staff Payroll Deduction Share (Sec. 36(1)(va))', severity: 'HIGH', logicSummary: "Evaluates compliance dynamically using selected payroll month and voucher dates." },
  { value: '36_1_VA_ESI_EMPLOYEE', clause: 'Clause 20(b)', label: 'ESI Staff Payroll Deduction Share (Sec. 36(1)(va))', severity: 'HIGH', logicSummary: "Tracks employee welfare grace thresholds automatically via voucher dates." },
  { value: '43B_GST_OUTPUT', clause: 'Clause 26', label: 'GST Invoices Output Liability (Sec. 43B)', severity: 'HIGH', logicSummary: "Dues verified against report level ITR deadline using user payment entry dates." },
  { value: '43B_GST_RCM', clause: 'Clause 26', label: 'GST Reverse Charge Mechanism Liabilities (Sec. 43B)', severity: 'HIGH', logicSummary: "Reverse charge liabilities evaluated against centralized filing cut-off dates." },
  { value: '43B_GST_INTEREST', clause: 'Clause 26', label: 'GST Interest Payable (Sec. 43B)', severity: 'HIGH', logicSummary: "Interest on late GST payments requires actual discharge." },
  { value: '43B_GST_LATE_FEE', clause: 'Clause 26', label: 'GST Late Fee Payable (Sec. 43B)', severity: 'HIGH', logicSummary: "Late fees on returns require actual discharge before ITR." },
  { value: '43B_PF_EMPLOYER', clause: 'Clause 26', label: 'PF Company Matching Contribution (Sec. 43B)', severity: 'HIGH', logicSummary: "Employer statutory retirement shares evaluated using the centralized report deadline." },
  { value: '43B_ESI_EMPLOYER', clause: 'Clause 26', label: 'ESI Company Matching Contribution (Sec. 43B)', severity: 'HIGH', logicSummary: "Employer insurance dues matched systematically using your specified deposit date parameters." },
  { value: '43B_BONUS', clause: 'Clause 26', label: 'Bonus / Gratuity Staff Provision (Sec. 43B)', severity: 'HIGH', logicSummary: "Bonus/gratuity disbursement clearance checks." },
  { value: '43B_INTEREST', clause: 'Clause 26', label: 'Interest Owed to Scheduled Banks (Sec. 43B)', severity: 'HIGH', logicSummary: "Bank financing costs. Accruals require recorded discharge entries before the ITR cut-off line." },
  { value: '43B_LEAVE_ENCASHMENT', clause: 'Clause 26', label: 'Staff Leave Encashment Provisions (Sec. 43B)', severity: 'HIGH', logicSummary: "Staff leave encashments provisions tracker under standard Section 43B rules." },
  { value: '43B_PROFESSIONAL_TAX', clause: 'Clause 26', label: 'Professional Tax Clearing Accounts (Sec. 43B)', severity: 'HIGH', logicSummary: "State professional tax tracking outlays ledger constraints under Section 43B execution." },
  { value: '43B_OTHER', clause: 'Clause 26', label: 'Alternative Section 43B Outlays', severity: 'HIGH', logicSummary: "Alternative statutory balance sheets accounts tracking liabilities under Section 43B." },
  { value: 'SEC_43B_H_MSME_VENDOR', clause: 'Clause 22', label: 'Overdue Trade Payables to MSME (Sec. 43B(h))', severity: 'HIGH', logicSummary: "Calculates disallowance based on 15 or 45-day payment thresholds to MSME registered suppliers." },
  { value: 'SEC_269SS', clause: 'Clause 31(a)', label: 'Cash Loan/Deposit Intake (Sec. 269SS)', severity: 'CRITICAL', logicSummary: "Loans taken tracked entirely from voucher aggregates automatically." },
  { value: 'SEC_269ST', clause: 'Clause 31(b)', label: 'High-Value Cash Receipt Realization (Sec. 269ST)', severity: 'CRITICAL', logicSummary: "Realized cash receipt limits processed from uploaded vouchers natively." },
  { value: 'SEC_269T', clause: 'Clause 31(c)', label: 'Cash Financing Settlement/Repayment (Sec. 269T)', severity: 'CRITICAL', logicSummary: "Repayments evaluated automatically from voucher logs without extra data forms." }
];

export interface LedgerScrutinyProfile {
  ledgerId: string;
  ledgerName: string;
  statutoryCategory: StatutoryCategory;
  is6ddExempt?: boolean;
  applied6ddSubclause?: string;
  relatedPartyType?: string;
  relatedPartyExcess?: string; 
  tdsDeducted?: boolean;
  actualTdsDepositDate?: string;
  contributionMonth?: string;
  actualFundDepositDate?: string;
  msmeInvoiceDate?: string;
  actualDischargeDate?: string;
  itrDueDate?: string;
  employeeContributionAmount?: string;
  msmeAgreementCeiling?: '15_DAYS' | '45_DAYS';
  mappingReason?: string;
  msmeCategory?: string;
  auditorAssessment?: {
    relatedPartyCategory?: string;
    relationshipDescription?: string;
    natureOfTransaction?: string;
    amountConsideredExcessive?: number;
    professionalJustification?: string;
    supportingEvidence?: string;
  };
}

export interface LedgerMapperProps {
  reportId: string;
  ledgers: any[];
  onMappingComplete: (data: any) => void;
  isLoading?: boolean;
  metadata?: any;
}

// =========================================================================
// 2. DOMAIN LOGIC UTILITIES & CONFIG-DRIVEN VALIDATION ENGINE
// =========================================================================

const getWelfareDueDate = (monthStr: string, dueDay: number = SYSTEM_CONFIG.PF_DUE_DAY) => {
  if (!monthStr) return 'Pending...';
  const [year, month] = monthStr.split('-');
  let nextMonth = parseInt(month, 10) + 1;
  let nextYear = parseInt(year, 10);
  if (nextMonth > 12) {
    nextMonth = 1;
    nextYear += 1;
  }
  return `${nextYear}-${nextMonth.toString().padStart(2, '0')}-${dueDay.toString().padStart(2, '0')}`;
};

const getMsmeDueDate = (invoiceDateStr: string | undefined, ceiling: '15_DAYS' | '45_DAYS' | undefined): string => {
  if (!invoiceDateStr || !ceiling) return 'Pending Input...';
  const date = new Date(invoiceDateStr);
  if (isNaN(date.getTime())) return 'Invalid Date';
  
  const daysToAdd = ceiling === '45_DAYS' ? 45 : 15;
  date.setDate(date.getDate() + daysToAdd);
  
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  
  return `${yyyy}-${mm}-${dd}`;
};

const getDaysDelay = (dueDateStr: string, actualDateStr: string | undefined): number => {
  if (!actualDateStr || !dueDateStr || dueDateStr.includes('Pending') || dueDateStr.includes('Invalid')) return 0;
  const due = new Date(dueDateStr);
  const actual = new Date(actualDateStr);
  if (isNaN(due.getTime()) || isNaN(actual.getTime())) return 0;

  const diffTime = actual.getTime() - due.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return diffDays > 0 ? diffDays : 0;
};

type ValidationRule = (prof: LedgerScrutinyProfile) => string | null;
const VALIDATION_ENGINE: Record<string, ValidationRule> = {};

TDS_CATEGORIES.forEach(c => VALIDATION_ENGINE[c] = p => {
    if (p.tdsDeducted === false && !p.mappingReason) return "Mandatory reasoning exception for non-deduction";
    if (p.tdsDeducted === true && !p.actualTdsDepositDate) return "TDS deposit date exception";
  return null;
});

WELFARE_CATEGORIES.forEach(c => VALIDATION_ENGINE[c] = p => 
  (!p.contributionMonth || !p.actualFundDepositDate) ? "Welfare contribution month or deposit date missing" : null
);

SEC_43B_CATEGORIES.forEach(c => VALIDATION_ENGINE[c] = p => 
  !p.actualDischargeDate ? "Actual discharge date missing" : null
);

VALIDATION_ENGINE['SEC_43B_H_MSME_VENDOR'] = p => 
  (!p.msmeInvoiceDate || !p.msmeAgreementCeiling || !p.actualDischargeDate) ? "MSME details incomplete (Invoice, Term, or Payment Date missing)" : null;

VALIDATION_ENGINE['SEC_40A3A'] = p => 
  !p.actualDischargeDate ? "Actual discharge date missing" : null;

VALIDATION_ENGINE['SEC_40A2B'] = p => 
  !p.auditorAssessment?.relatedPartyCategory ? "Related party category missing" : null;


// =========================================================================
// 3. MEMOIZED SUB-COMPONENTS
// =========================================================================

interface LedgerCardProps {
  ledgerId: string;
  ledgerName: string;
  profile: LedgerScrutinyProfile;
  isLocked: boolean;
  derivedItrDeadline: string;
  onUpdateProfile: (id: string, fields: Partial<LedgerScrutinyProfile>) => void;
  onInspect: (id: string, name: string) => void;
}

const LedgerCard = memo(({ 
  ledgerId, ledgerName, profile, isLocked, derivedItrDeadline, 
  onUpdateProfile, onInspect 
}: LedgerCardProps) => {
  
  const currentCat = profile.statutoryCategory;
  const ruleDef = STATUTORY_RULES_REGISTRY.find(r => r.value === currentCat);
  const isCritical = ruleDef?.severity === 'CRITICAL';
  
  const catStr = String(currentCat);
  const isTdsSection = TDS_CATEGORIES.includes(catStr as any);
  const isWelfareSection = WELFARE_CATEGORIES.includes(catStr as any);
  const is43bSection = SEC_43B_CATEGORIES.includes(catStr as any) || currentCat === 'SEC_40A3A';
  const isMsmeSection = currentCat === 'SEC_43B_H_MSME_VENDOR';
  const isBankingSection = ['SEC_269SS', 'SEC_269ST', 'SEC_269T', 'SEC_40A3'].includes(catStr);

  const derivedWelfareDueDate = isWelfareSection ? getWelfareDueDate(profile.contributionMonth || "") : "";
  const welfareDelay = getDaysDelay(derivedWelfareDueDate, profile.actualFundDepositDate);

  const derivedMsmeDueDate = isMsmeSection ? getMsmeDueDate(profile.msmeInvoiceDate, profile.msmeAgreementCeiling) : "";
  const msmeDelay = getDaysDelay(derivedMsmeDueDate, profile.actualDischargeDate);

  return (
    <Card className={`transition-all border rounded-xl shadow-sm ${currentCat !== 'UNMAPPED' && currentCat !== 'NONE' ? 'border-primary/30 bg-primary/[0.01]' : 'border-slate-200'} ${isLocked ? 'pointer-events-none select-none opacity-75' : ''}`}>
      <CardContent className="p-4 space-y-3">
        
        {/* IDENTITY INFORMATION BLOCK */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <h3 className="font-black text-slate-900 text-xl tracking-tight">{ledgerName}</h3>
              {isCritical && (
                <span className="text-[9px] bg-red-50 text-red-600 px-2.5 py-1 rounded-full font-black uppercase flex items-center gap-1 border border-red-100">
                  <AlertCircle className="w-3 h-3" /> Potential Tax Impact
                </span>
              )}
            </div>
            <div className="flex items-center gap-3 text-[10px] text-slate-400 font-bold uppercase tracking-wider">
              <div className="flex items-center gap-1"><Building2 className="w-3.5 h-3.5" /> General Ledger ID: <span className="font-mono">{ledgerId ? ledgerId.substring(0,8) : 'GEN_LINE'}</span></div>
              <button onClick={() => onInspect(ledgerId, ledgerName)} className="text-primary/70 hover:text-primary flex items-center gap-1 font-black cursor-pointer underline decoration-dotted pointer-events-auto">
                <Eye className="w-3 h-3" /> Inspect Transaction Envelope
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <Select value={currentCat} onValueChange={(val) => onUpdateProfile(ledgerId, { statutoryCategory: val as StatutoryCategory, mappingReason: `Assigned verification pathway: ${val}` })}>
              <SelectTrigger className={`w-full lg:w-[380px] font-bold text-xs h-10 rounded-xl border bg-white ${currentCat !== 'UNMAPPED' && currentCat !== 'NONE' ? 'border-primary/40' : 'border-slate-200'}`}>
                <SelectValue placeholder="Assign Audit Category..." />
              </SelectTrigger>
              <SelectContent className="font-bold rounded-2xl p-2 max-h-72 overflow-y-auto">
                {STATUTORY_RULES_REGISTRY.map(rule => (
                  <SelectItem key={rule.value} value={rule.value} className="rounded-xl py-2.5">
                    {rule.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* REASONING COMPACT INPUT */}
        {ruleDef && currentCat !== 'UNMAPPED' && (
           <div className="px-1 flex items-center gap-2 animate-in fade-in duration-300">
             <label className="text-[9px] font-black uppercase tracking-widest text-slate-500 flex items-center gap-1 whitespace-nowrap">
               <FileText className="w-3 h-3" /> Justification
               {isTdsSection && profile.tdsDeducted === false && <span className="text-red-500 font-black shrink-0 font-mono text-[9px] ml-1 uppercase">(*Req)</span>}
             </label>
             <input  
               type="text" 
               placeholder="Auditor notes..."
               value={profile.mappingReason || ""}
               onChange={(e) => onUpdateProfile(ledgerId, { mappingReason: e.target.value })}
               className={`flex-1 px-3 h-8 text-[11px] border rounded-lg outline-none bg-slate-50 font-bold transition-colors ${isTdsSection && profile.tdsDeducted === false && !profile.mappingReason?.trim() ? 'border-red-300 bg-red-50/20 focus:border-red-400' : 'focus:border-primary/40'}`}
             />
           </div>
        )}

        {/* TDS Sections Form Layout */}
        {isTdsSection && (
          <div className="pt-2 border-t border-dashed border-slate-200 space-y-2 animate-in fade-in duration-300">
            <div className="flex items-center gap-4 bg-slate-50 p-2 rounded-lg border">
              <span className="text-[10px] font-black uppercase text-slate-700 tracking-wider">Was TDS Deducted?</span>
              <div className="flex items-center gap-6">
                <label className="flex items-center gap-1.5 font-bold text-sm cursor-pointer select-none">
                  <input type="radio" name={`tds_ded_${ledgerId}`} checked={profile.tdsDeducted === true} onChange={() => onUpdateProfile(ledgerId, { tdsDeducted: true })} className="w-4 h-4 accent-primary" />
                  YES
                </label>
                <label className="flex items-center gap-1.5 font-bold text-sm cursor-pointer select-none text-red-600">
                  <input type="radio" name={`tds_ded_${ledgerId}`} checked={profile.tdsDeducted === false} onChange={() => onUpdateProfile(ledgerId, { tdsDeducted: false })} className="w-4 h-4 accent-red-600" />
                  NO (Direct Disallowance Pass)
                </label>
              </div>
            </div>
            {profile.tdsDeducted && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-in slide-in-from-top-2 duration-300">
                <div className="space-y-1">
                  <label className="text-[9px] font-black text-slate-500 uppercase flex items-center gap-1"><CheckCircle2 className="w-3 h-3"/> TDS Deposit Date</label>
                  <input type="date" value={profile.actualTdsDepositDate} onChange={(e) => onUpdateProfile(ledgerId, { actualTdsDepositDate: e.target.value })} className="w-full font-bold text-[11px] h-8 px-2 bg-slate-50 border rounded-lg outline-none focus:border-primary/40 text-slate-700 cursor-pointer"/>
                </div>
                <div className="space-y-1.5 opacity-60">
                  <label className="text-[9px] font-black text-slate-400 uppercase flex items-center gap-1"><Briefcase className="w-3 h-3"/> Section 139(1) Filing Cut-off</label>
                  <div className="w-full font-mono font-black text-xs h-11 px-4 bg-slate-100 flex items-center rounded-xl border border-slate-200 text-slate-500">{derivedItrDeadline}</div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Staff Payroll Contributions Form Layout */}
        {isWelfareSection && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-dashed border-slate-100 animate-in fade-in slide-in-from-top-2 duration-300">
            <div className="space-y-1.5">
              <label className="text-[9px] font-black text-slate-500 uppercase flex items-center gap-1"><Calendar className="w-3 h-3"/> Contribution Payroll Month</label>
              <input type="month" value={profile.contributionMonth} onChange={(e) => onUpdateProfile(ledgerId, { contributionMonth: e.target.value })} className="w-full font-bold text-xs h-11 px-4 bg-slate-50 border-2 border-slate-200 rounded-xl outline-none focus:border-primary/30 text-slate-700 cursor-pointer"/>
            </div>
            <div className="space-y-1.5">
              <label className="text-[9px] font-black text-slate-400 uppercase flex items-center gap-1"><Calendar className="w-3 h-3"/> Derived Engine Due Date</label>
              <div className="w-full font-mono font-black text-xs h-11 px-4 bg-amber-50/50 flex items-center rounded-xl border border-amber-200 text-amber-700">{derivedWelfareDueDate}</div>
            </div>
            <div className="space-y-1.5">
              <label className="text-[9px] font-black text-slate-500 uppercase flex items-center gap-1"><CheckCircle2 className="w-3 h-3"/> Actual Fund Deposit Date</label>
              <input type="date" value={profile.actualFundDepositDate} onChange={(e) => onUpdateProfile(ledgerId, { actualFundDepositDate: e.target.value })} className="w-full font-bold text-xs h-11 px-4 bg-slate-50 border-2 border-slate-200 rounded-xl outline-none focus:border-primary/30 text-slate-700 cursor-pointer"/>
              {welfareDelay > 0 && (
                <span className="text-[9px] font-black uppercase text-red-600 mt-1 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> Deposited {welfareDelay} days late</span>
              )}
            </div>
          </div>
        )}

        {/* Section 43B Form Layout */}
        {is43bSection && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-dashed border-slate-100 animate-in fade-in slide-in-from-top-2 duration-300">
            <div className="space-y-1.5">
              <label className="text-[9px] font-black text-slate-500 uppercase flex items-center gap-1"><CheckCircle2 className="w-3 h-3"/> Actual Payment / Discharge Date</label>
              <input type="date" value={profile.actualDischargeDate} onChange={(e) => onUpdateProfile(ledgerId, { actualDischargeDate: e.target.value })} className="w-full font-bold text-xs h-11 px-4 bg-slate-50 border-2 border-slate-200 rounded-xl outline-none focus:border-primary/30 text-slate-700 cursor-pointer"/>
            </div>
            <div className="space-y-1.5 opacity-60">
              <label className="text-[9px] font-black text-slate-400 uppercase flex items-center gap-1"><Briefcase className="w-3 h-3"/> Section 139(1) Filing Cut-off</label>
              <div className="w-full font-mono font-black text-xs h-11 px-4 bg-slate-100 flex items-center rounded-xl border border-slate-200 text-slate-500">{derivedItrDeadline}</div>
            </div>
          </div>
        )}

        {/* Micro Enterprise Structures Form Layout (43B(h)) */}
        {isMsmeSection && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-4 border-t border-dashed border-slate-100 animate-in fade-in slide-in-from-top-2 duration-300">
            <div className="space-y-1.5">
              <label className="text-[9px] font-black text-purple-700 uppercase flex items-center gap-1"><Calendar className="w-3 h-3"/> Invoice Date</label>
              <input type="date" value={profile.msmeInvoiceDate} onChange={(e) => onUpdateProfile(ledgerId, { msmeInvoiceDate: e.target.value })} className="w-full font-bold text-xs h-11 px-4 bg-slate-50 border-2 border-slate-200 rounded-xl outline-none focus:border-primary/30 text-slate-700 cursor-pointer"/>
            </div>
            <div className="space-y-1.5">
              <label className="text-[9px] font-black text-purple-700 uppercase flex items-center gap-1"><FileText className="w-3 h-3"/> Supply Terms</label>
              <Select value={profile.msmeAgreementCeiling} onValueChange={(val) => onUpdateProfile(ledgerId, { msmeAgreementCeiling: val as '15_DAYS' | '45_DAYS' })}>
                <SelectTrigger className="w-full font-bold text-xs h-11 border-2 border-slate-200 bg-slate-50 rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="font-bold text-xs rounded-xl">
                  <SelectItem value="15_DAYS">15 Days (No Contract)</SelectItem>
                  <SelectItem value="45_DAYS">45 Days Max (Written)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <label className="text-[9px] font-black text-amber-600 uppercase flex items-center gap-1"><Calendar className="w-3 h-3"/> Legal Max Due Date</label>
              <div className="w-full font-mono font-black text-xs h-11 px-4 bg-amber-50/50 flex items-center rounded-xl border border-amber-200 text-amber-700">
                {derivedMsmeDueDate}
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-[9px] font-black text-purple-700 uppercase flex items-center gap-1"><CheckCircle2 className="w-3 h-3"/> Actual Payment</label>
              <input type="date" value={profile.actualDischargeDate} onChange={(e) => onUpdateProfile(ledgerId, { actualDischargeDate: e.target.value })} className="w-full font-bold text-xs h-11 px-4 bg-slate-50 border-2 border-slate-200 rounded-xl outline-none focus:border-primary/30 text-slate-700 cursor-pointer"/>
              {msmeDelay > 0 && (
                <span className="text-[9px] font-black uppercase text-red-600 mt-1 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> Disallowance Risk: Delayed by {msmeDelay} days</span>
              )}
            </div>
          </div>
        )}

        {/* Automated Aggregates Informational Panel for Banking Penals */}
        {isBankingSection && (
          <div className="p-4 bg-blue-50/50 border border-blue-200 rounded-2xl flex items-start gap-2.5 text-xs text-blue-700 animate-in slide-in-from-top-2 duration-300">
            <Database className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <div>
              <span className="font-black uppercase text-[10px] tracking-wider text-blue-900 block mb-0.5">Automated Transaction Forensic Scanning Active</span>
              The compliance validation rules engine maps, calculates, and parses individual voucher transactions natively from your uploaded dataset records based on this category. Manual date entry is intentionally suppressed.
            </div>
          </div>
        )}

        {/* Professional Judgement Panel for 40A(2)(b) */}
        {currentCat === 'SEC_40A2B' && (
          <div className="flex flex-col gap-4 pt-4 border-t border-dashed border-slate-100 animate-in fade-in slide-in-from-top-2 duration-300">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-[9px] font-black text-slate-500 uppercase flex items-center gap-1">Related Party Category</label>
                <Select 
                  value={profile.auditorAssessment?.relatedPartyCategory || ''} 
                  onValueChange={(val) => onUpdateProfile(ledgerId, { auditorAssessment: { ...profile.auditorAssessment, relatedPartyCategory: val } })}
                >
                  <SelectTrigger className="w-full font-bold text-xs h-11 border-2 border-slate-200 bg-slate-50 rounded-xl">
                    <SelectValue placeholder="Select Category..." />
                  </SelectTrigger>
                  <SelectContent className="font-bold text-xs rounded-xl">
                    <SelectItem value="Director">Director</SelectItem>
                    <SelectItem value="Relative of Director">Relative of Director</SelectItem>
                    <SelectItem value="Partner">Partner</SelectItem>
                    <SelectItem value="Relative of Partner">Relative of Partner</SelectItem>
                    <SelectItem value="Shareholder">Shareholder</SelectItem>
                    <SelectItem value="Group Company">Group Company</SelectItem>
                    <SelectItem value="Specified Person">Specified Person</SelectItem>
                    <SelectItem value="Other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <label className="text-[9px] font-black text-slate-500 uppercase flex items-center gap-1">Amount considered excessive (₹)</label>
                <input 
                  type="number" 
                  value={profile.auditorAssessment?.amountConsideredExcessive ?? 0} 
                  onChange={(e) => onUpdateProfile(ledgerId, { auditorAssessment: { ...profile.auditorAssessment, amountConsideredExcessive: Number(e.target.value) } })} 
                  className="w-full font-bold text-xs h-11 px-4 bg-slate-50 border-2 border-slate-200 rounded-xl outline-none focus:border-primary/30 text-slate-700"
                />
              </div>
            </div>
          </div>
        )}

      </CardContent>
    </Card>
  );
}, (prev, next) => {
  return prev.isLocked === next.isLocked && prev.profile === next.profile;
});


// =========================================================================
// 4. MAIN ORCHESTRATOR COMPONENT
// =========================================================================

export default function LedgerMapperWorkspace({ reportId, ledgers = [], onMappingComplete, isLoading: parentLoading, metadata }: LedgerMapperProps) {
  const { toast } = useToast();

  const [profiles, setProfiles] = useState<Record<string, LedgerScrutinyProfile>>({});
  const [searchTerm, setSearchTerm] = useState("");
  const deferredSearchTerm = useDeferredValue(searchTerm);

  // 🚀 FIXED: Normalize string ledgers into UnifiedLedgerStructure objects
  const activeLedgers = useMemo(() => {
    return (ledgers || []).map((l: any) => {
      if (typeof l === 'string') {
        return { ledger_id: l, ledger_name: l };
      }
      return {
        ledger_id: l?.ledger_id || l?.ledger_name || String(l || ''),
        ledger_name: l?.ledger_name || l?.ledger_id || String(l || 'Unnamed Account Head')
      };
    });
  }, [ledgers]);

  const [isSaving, setIsSaving] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showUnmappedWarning, setShowUnmappedWarning] = useState(false);
  const [hasAcknowledgedLeakage, setHasAcknowledgedLeakage] = useState(false);

  const [drawerLedgerId, setDrawerLedgerId] = useState<string | null>(null);
  const [drawerLedgerName, setDrawerLedgerName] = useState<string | null>(null);
  const [liveVoucherItems, setLiveVoucherItems] = useState<any[]>([]);
  const [isDrawerLoading, setIsDrawerLoading] = useState(false);
  const [sampleCache, setSampleCache] = useState<Record<string, any[]>>({});
  const [isDirty, setIsDirty] = useState(false);

  const derivedItrDeadline = useMemo<string>(() => {
    const ay = metadata?.assessment_year || "2025-26";
    const startingYearNum = parseInt(ay.split("-")[0], 10) || 2025;

    if (metadata?.audit_type === 'CORPORATE_44AB') return `${startingYearNum}-10-31`;
    if (metadata?.audit_type === 'TRANSFER_PRICING') return `${startingYearNum}-11-30`;
    return `${startingYearNum}-09-30`;
  }, [metadata]);

  const generateInitialProfile = useCallback((id: string, name: string): LedgerScrutinyProfile => ({
    ledgerId: id,
    ledgerName: name,
    statutoryCategory: 'UNMAPPED',
    tdsDeducted: true,
    is6ddExempt: false,
    applied6ddSubclause: 'RULE_6DD_2E',
    relatedPartyType: '',
    relatedPartyExcess: '',
    contributionMonth: '',
    actualTdsDepositDate: '',
    actualFundDepositDate: '',
    msmeInvoiceDate: '',
    actualDischargeDate: '',
    itrDueDate: derivedItrDeadline,
    employeeContributionAmount: '',
    msmeAgreementCeiling: '15_DAYS',
    mappingReason: '',
    auditorAssessment: {
      amountConsideredExcessive: 0
    }
  }), [derivedItrDeadline]);

  const handleUpdateProfile = useCallback((ledgerId: string, fields: Partial<LedgerScrutinyProfile>) => {
    setIsDirty(true);
    setProfiles(prev => {
      const base = prev[ledgerId] || generateInitialProfile(ledgerId, activeLedgers.find((l: any) => l.ledger_id === ledgerId)?.ledger_name || '');
      return { ...prev, [ledgerId]: { ...base, ...fields } };
    });
  }, [activeLedgers, generateInitialProfile]);

  const handleInitialSubmitCheck = () => {
    const missingFields = activeLedgers.find((l: any) => {
      const prof = profiles[l.ledger_id];
      if (!prof || prof.statutoryCategory === 'UNMAPPED' || prof.statutoryCategory === 'NONE') return false;

      const validationRule = VALIDATION_ENGINE[String(prof.statutoryCategory)];
      if (validationRule) {
        const error = validationRule(prof);
        if (error) {
           toast({ 
            title: "Incomplete Profile Identified", 
            description: `${error} on account: ${l.ledger_name}`, 
            variant: "destructive" 
          });
          return true;
        }
      }
      return false;
    });

    if (missingFields) return;
    
    setShowUnmappedWarning(unmappedCount > 0);
    setHasAcknowledgedLeakage(false);
    setShowConfirmModal(true);
  };

  const activeRuleCounts = useMemo(() => {
    const counts: Record<string, number> = { 
      "Clause 21(b) TDS Exceptions": 0, 
      "Clause 21(d) 40A(3)/3A Cash": 0, 
      "Clause 23 Related Parties": 0, 
      "Clause 20(b) Employee Welfare": 0, 
      "Clause 26 43B Hooks": 0, 
      "Clause 22 MSME Suppliers": 0, 
      "Clause 31 Banking Penals": 0 
    };
    Object.values(profiles).forEach(p => {
      const cat = String(p.statutoryCategory);
      if (TDS_CATEGORIES.includes(cat as any)) counts["Clause 21(b) TDS Exceptions"]++;
      if (['SEC_40A3', 'SEC_40A3A'].includes(cat)) counts["Clause 21(d) 40A(3)/3A Cash"]++;
      if (cat === 'SEC_40A2B') counts["Clause 23 Related Parties"]++;
      if (WELFARE_CATEGORIES.includes(cat as any)) counts["Clause 20(b) Employee Welfare"]++;
      if (SEC_43B_CATEGORIES.includes(cat as any)) counts["Clause 26 43B Hooks"]++;
      if (cat === 'SEC_43B_H_MSME_VENDOR') counts["Clause 22 MSME Suppliers"]++;
      if (['SEC_269SS', 'SEC_269ST', 'SEC_269T'].includes(cat)) counts["Clause 31 Banking Penals"]++;
    });
    return counts;
  }, [profiles]);

  const filteredLedgers = useMemo(() => {
    return activeLedgers.filter((l: any) => (l?.ledger_name || "").toLowerCase().includes(deferredSearchTerm.toLowerCase()));
  }, [activeLedgers, deferredSearchTerm]);

  const explicitDecisionsCount = useMemo(() => {
    return Object.keys(profiles).filter(k => profiles[k]?.statutoryCategory && profiles[k]?.statutoryCategory !== 'UNMAPPED').length;
  }, [profiles]);

  const unmappedCount = useMemo(() => activeLedgers.length - explicitDecisionsCount, [activeLedgers, explicitDecisionsCount]);

  const parentRef = React.useRef<HTMLDivElement>(null);

  const virtualizer = useVirtualizer({
    count: filteredLedgers.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 70,
    overscan: 10,
  });

  const handleInspectDrawer = useCallback((id: string, name: string) => {
    setDrawerLedgerId(id);
    setDrawerLedgerName(name);
  }, []);

  const submitMappings = async () => {
    setShowConfirmModal(false);
    setIsSaving(true);
    try {
      const mappingItems: FinalMappingPayloadItem[] = activeLedgers.map((l: any) => {
        const currentLedgerId = l.ledger_id;
        const currentLedgerName = l.ledger_name;
        const prof = profiles[currentLedgerId] || generateInitialProfile(currentLedgerId, currentLedgerName);
        const rawCategory = prof.statutoryCategory;
        
        let type: IngestionLedgerType = "UNMAPPED";
        let isCapital = false;
        let finalCategory: MatchingSectionValue = "UNMAPPED";
        let subCat = "GENERAL";

        const catStr = String(rawCategory);
        const isTdsSection = TDS_CATEGORIES.includes(catStr as any);
        const isWelfareSection = WELFARE_CATEGORIES.includes(catStr as any);
        const is43bSection = SEC_43B_CATEGORIES.includes(catStr as any);
        const isMsmeSection = rawCategory === 'SEC_43B_H_MSME_VENDOR';

        if (catStr.startsWith('SEC_40_A_IA_')) { finalCategory = 'SEC_40_A_IA'; subCat = rawCategory.replace('SEC_40_A_IA_', ''); type = 'EXPENSE'; }
        else if (rawCategory === 'SEC_40A3') { finalCategory = 'SEC_40A3'; type = 'EXPENSE'; }
        else if (rawCategory === 'SEC_40A3A') { finalCategory = 'SEC_40A3A'; type = 'EXPENSE'; }
        else if (rawCategory === 'SEC_269ST') { finalCategory = 'SEC_269ST'; type = 'REVENUE'; }
        else if (rawCategory === 'SEC_269SS') { finalCategory = 'SEC_269SS'; type = 'LIABILITY'; isCapital = true; }
        else if (rawCategory === 'SEC_269T') { finalCategory = 'SEC_269T'; type = 'LIABILITY'; isCapital = true; }
        else if (rawCategory === '36_1_VA_PF_EMPLOYEE') { finalCategory = 'SEC_36_1_VA'; subCat = 'PF'; type = 'EMPLOYEE_BENEFIT_LIABILITY'; }
        else if (rawCategory === '36_1_VA_ESI_EMPLOYEE') { finalCategory = 'SEC_36_1_VA'; subCat = 'ESI'; type = 'EMPLOYEE_BENEFIT_LIABILITY'; }
        else if (rawCategory === 'SEC_40A2B') { finalCategory = 'SEC_40A2B'; type = 'EXPENSE'; }
        else if (rawCategory === 'SEC_43B_H_MSME_VENDOR') { finalCategory = 'SEC_43B_H_MSME_VENDOR'; subCat = prof.msmeAgreementCeiling || '15_DAYS'; type = 'EXPENSE'; }
        else if (SEC_43B_CATEGORIES.includes(catStr as any)) { finalCategory = 'SEC_43B'; subCat = rawCategory.replace('43B_', ''); type = 'LIABILITY'; }

        return {
          ledger_id: currentLedgerId,
          ledger_name: currentLedgerName,
          statutory_category: rawCategory,
          ledger_type: type,
          is_capital_item: isCapital,
          is_6dd_exempt: !!prof.is6ddExempt,
          is_related_party: finalCategory === 'SEC_40A2B',
          rule_inputs: {
             actual_discharge_date: (is43bSection || isMsmeSection || rawCategory === 'SEC_40A3A') ? prof.actualDischargeDate || null : null,
             actual_tds_deposit_date: (isTdsSection && prof.tdsDeducted) ? prof.actualTdsDepositDate || null : null,
             invoice_date: isMsmeSection ? prof.msmeInvoiceDate || null : null,
             section_139_1_due_date: derivedItrDeadline,
             mapping_reason: prof.mappingReason || 'Verified Working Paper Ledger Head Pass',
             tds_deducted: isTdsSection ? (prof.tdsDeducted ? 'YES' : 'NO') : 'NA',
             agreement_days: prof.msmeAgreementCeiling || '15_DAYS',
             related_party_category: finalCategory === 'SEC_40A2B' ? prof.relatedPartyType || null : null,
             amount_considered_excessive: prof.auditorAssessment?.amountConsideredExcessive || null,
             professional_justification: prof.auditorAssessment?.professionalJustification || null
          },
          msme_category: prof.msmeCategory || "NONE",
          related_party_excess: prof.relatedPartyExcess ? parseFloat(prof.relatedPartyExcess) : 0,
          contribution_month: isWelfareSection ? prof.contributionMonth || null : null,
          deposit_date: isWelfareSection 
            ? (prof.actualFundDepositDate || null) 
            : (isTdsSection && prof.tdsDeducted) 
              ? (prof.actualTdsDepositDate || null) 
              : null,
          auditor_assessment: finalCategory === 'SEC_40A2B' ? prof.auditorAssessment : undefined
        };
      });

      await auditService.confirmMappings(reportId, mappingItems);

      setIsLocked(true);
      setIsDirty(false);
      onMappingComplete(mappingItems);
      toast({ title: "Analysis Active", description: "Audit working parameters locked and recorded successfully." });
    } catch (err: any) {
      toast({ title: "Submission Failed", description: err.message || "Server verification error.", variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8 py-10 px-4 animate-in fade-in duration-700 relative">
      
      {/* HEADER BAR */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-slate-100 pb-8">
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.2em] text-[10px]">
            <Layers className="w-3.5 h-3.5" />
            Phase 2: Operational Data-Mapping Workspace
          </div>
          <h2 className="text-5xl font-black uppercase tracking-tighter italic text-slate-900 leading-none">
            Audit <span className="text-primary">Logic</span>
          </h2>
          {isLocked && (
            <div className="flex items-center gap-2 text-red-600 font-bold text-[10px] uppercase bg-red-50 px-3 py-1 rounded-lg w-fit">
              <Lock className="w-3 h-3" /> Report Locked (Form 3CD Ingest Ready)
            </div>
          )}
        </div>

        {!isLocked && (
          <div className="relative w-full md:w-96 group">
            <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-focus-within:text-primary transition-colors" />
            <input type="text" placeholder="Search general accounts..." className="w-full pl-14 pr-6 py-5 bg-slate-50 border-2 border-transparent rounded-[2rem] text-sm font-bold focus:bg-white focus:border-primary/20 outline-none shadow-sm transition-all" onChange={(e) => setSearchTerm(e.target.value)} />
          </div>
        )}
      </div>

      {/* CORE CARDS SCROLL LIST */}
      <div 
        ref={parentRef} 
        className="h-[800px] overflow-y-auto w-full pr-4 custom-scrollbar rounded-[2rem] border border-slate-100 bg-slate-50/30 shadow-inner p-4"
      >
        {filteredLedgers.length > 0 ? (
          <div
            style={{
              height: `${virtualizer.getTotalSize()}px`,
              width: '100%',
              position: 'relative',
            }}
          >
            {virtualizer.getVirtualItems().map((virtualItem) => {
              const ledger = filteredLedgers[virtualItem.index];
              const currentLedgerId = ledger.ledger_id;
              const currentLedgerName = ledger.ledger_name;
              const prof = profiles[currentLedgerId] || generateInitialProfile(currentLedgerId, currentLedgerName);

              return (
                <div
                  key={virtualItem.key}
                  ref={virtualizer.measureElement}
                  data-index={virtualItem.index}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    transform: `translateY(${virtualItem.start}px)`,
                    paddingBottom: '16px'
                  }}
                >
                  <LedgerCard 
                    ledgerId={currentLedgerId}
                    ledgerName={currentLedgerName}
                    profile={prof}
                    isLocked={isLocked}
                    derivedItrDeadline={derivedItrDeadline}
                    onUpdateProfile={handleUpdateProfile}
                    onInspect={handleInspectDrawer}
                  />
                </div>
              );
            })}
          </div>
        ) : (
          <div className="h-64 flex flex-col items-center justify-center bg-white rounded-[2rem] border-2 border-dashed border-slate-200">
             <Search className="w-12 h-12 text-slate-200 mb-4" />
             <p className="text-slate-400 font-bold uppercase text-xs">No accounts match your current search context</p>
          </div>
        )}
      </div>

      {/* FOOTER ROW */}
      <div className="sticky bottom-8 p-8 bg-slate-900 shadow-[0_20px_50px_rgba(0,0,0,0.3)] rounded-[2.5rem] flex flex-col md:flex-row items-center justify-between gap-6 z-40 border border-white/5">
        <div className="flex items-center gap-6">
          <div className="h-16 w-16 rounded-[1.25rem] bg-primary flex flex-col items-center justify-center text-white shadow-lg">
            {isLocked ? <Lock className="w-6 h-6" /> : <CheckCircle2 className="w-6 h-6" />}
          </div>
          <div className="space-y-1">
            <p className="text-white font-black uppercase tracking-[0.1em] text-sm">Mapping Ready</p>
            <p className="text-slate-400 text-xs font-bold uppercase tracking-wider">All mapped ledgers will now be evaluated against their selected statutory rules and configured thresholds.</p>
          </div>
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto">
          <Button size="lg" onClick={handleInitialSubmitCheck} disabled={parentLoading || isSaving || isLocked} className="flex-1 md:w-72 font-black uppercase tracking-[0.1em] px-8 h-16 rounded-2xl bg-white text-slate-900 hover:bg-primary hover:text-white transition-all shadow-2xl">
            {isSaving ? <Loader2 className="animate-spin w-5 h-5" /> : isLocked ? "Audit Locked" : "Run Tax Audit"}
          </Button>
        </div>
      </div>

      {/* CONFIRMATION DIALOG MODAL LAYOUT */}
      <Dialog open={showConfirmModal} onOpenChange={setShowConfirmModal}>
        <DialogContent className="sm:max-w-[540px] p-0 overflow-hidden rounded-[2.5rem] border-none bg-white shadow-2xl">
          <div className="bg-amber-500 p-8 text-slate-950 flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-slate-950/10 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 text-slate-950" />
            </div>
            <div>
              <DialogTitle className="text-2xl font-black uppercase tracking-tighter italic leading-none mb-1">Freeze Papers?</DialogTitle>
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-800 leading-none">Confirming will lock your mappings and execute the transaction calculation arrays.</p>
            </div>
          </div>

          <div className="p-8 space-y-6">
            {showUnmappedWarning ? (
              <div className="p-5 bg-red-50 border-2 border-red-200 rounded-3xl space-y-3 animate-in shake duration-300">
                <div className="flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h4 className="text-sm font-black uppercase text-red-800">Audit Coverage Leakage</h4>
                    <p className="text-xs font-bold text-red-700/90 leading-normal">
                      Warning: You have left {unmappedCount} ledgers completely unmapped. The verification loops will skip these entries, which could drop hidden disallowances or risk evidence trails.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 pt-2 border-t border-red-200/50">
                  <input type="checkbox" id="override_chk" className="w-4 h-4 accent-red-700 cursor-pointer" checked={hasAcknowledgedLeakage} onChange={(e) => setHasAcknowledgedLeakage(e.target.checked)} />
                  <label htmlFor="override_chk" className="text-[10px] font-black uppercase text-red-900 tracking-wider cursor-pointer select-none">I acknowledge coverage leakage and explicitly authorize bypass</label>
                </div>
              </div>
            ) : (
              <DialogDescription className="text-sm font-medium text-slate-500 leading-relaxed">
                Freezing will lock the current configuration matrix state directly into the background verification calculator engine loop.
              </DialogDescription>
            )}

            <div className="space-y-2">
              <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-1">Estimated Rules Activated</h4>
              <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4 space-y-2.5 max-h-40 overflow-y-auto">
                {Object.entries(activeRuleCounts).map(([ruleName, count]) => (
                  <div key={ruleName} className="flex justify-between items-center text-xs font-bold">
                    <span className="text-slate-600 uppercase text-[10px]">{ruleName}</span>
                    <span className={`px-2.5 py-0.5 rounded-md font-mono text-[10px] ${count > 0 ? 'bg-primary/10 text-primary font-black' : 'bg-slate-200/60 text-slate-400'}`}>
                      {count} {count === 1 ? 'account' : 'accounts'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <Button variant="outline" className="flex-1 font-black uppercase tracking-wider text-[10px] h-14 rounded-2xl border-2 border-slate-200 hover:bg-slate-50" onClick={() => setShowConfirmModal(false)}>Cancel</Button>
              <Button disabled={showUnmappedWarning && !hasAcknowledgedLeakage} className="flex-[2] bg-slate-900 text-white hover:bg-primary font-black uppercase tracking-widest text-[10px] h-14 rounded-2xl shadow-xl transition-all group disabled:bg-slate-100 disabled:text-slate-400" onClick={submitMappings}>
                Proceed <ArrowRight className="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform" />
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}