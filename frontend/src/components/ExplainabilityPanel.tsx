import React from 'react';
import { AlertCircle, Scale, FileSpreadsheet, ChevronRight, Check } from 'lucide-react';

interface ExplainabilityProps {
  violation: {
    rule_code: string;
    rule_name: string;
    violation_amount: number;
    statutory_section: string;
    ledger_name: string;
    date: string;
    threshold_used: any;
    confidence_score: number;
  };
}

export default function ExplainabilityPanel({ violation }: ExplainabilityProps) {
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden shadow-2xl font-sans text-gray-200">
      
      {/* Header */}
      <div className="bg-rose-950/30 border-b border-rose-900/50 p-6 flex items-start justify-between">
        <div>
          <div className="flex items-center text-rose-400 font-semibold mb-2">
            <AlertCircle className="w-5 h-5 mr-2" />
            Statutory Violation Detected
          </div>
          <h2 className="text-2xl font-bold text-white">{violation.rule_name}</h2>
          <p className="text-gray-400 mt-1">Section {violation.statutory_section} of the Income Tax Act</p>
        </div>
        <div className="text-right">
          <div className="text-sm text-gray-400 uppercase tracking-wider font-semibold mb-1">Violation Impact</div>
          <div className="text-3xl font-bold text-rose-400">
            ₹{violation.violation_amount.toLocaleString('en-IN')}
          </div>
        </div>
      </div>

      {/* Lineage Trace (The "Why") */}
      <div className="p-6">
        <h3 className="text-sm uppercase tracking-wider text-gray-500 font-bold mb-6">Execution Lineage Trace</h3>
        
        <div className="space-y-6">
          
          {/* Step 1: Raw Data */}
          <div className="flex">
            <div className="flex flex-col items-center mr-6">
              <div className="w-10 h-10 rounded-full bg-blue-900/30 border border-blue-500/30 flex items-center justify-center">
                <FileSpreadsheet className="w-5 h-5 text-blue-400" />
              </div>
              <div className="w-px h-full bg-gray-800 mt-2"></div>
            </div>
            <div className="pb-6">
              <h4 className="font-semibold text-lg text-white">Ingestion Engine</h4>
              <p className="text-gray-400 text-sm mt-1 mb-3">Canonical Transaction Parsed from Tally XML.</p>
              <div className="bg-gray-950 rounded-lg p-4 font-mono text-sm border border-gray-800">
                <div className="flex justify-between mb-1"><span className="text-gray-500">Date:</span> <span>{violation.date}</span></div>
                <div className="flex justify-between mb-1"><span className="text-gray-500">Ledger:</span> <span>{violation.ledger_name}</span></div>
                <div className="flex justify-between"><span className="text-gray-500">Amount:</span> <span>₹{violation.violation_amount.toLocaleString('en-IN')}</span></div>
              </div>
            </div>
          </div>

          {/* Step 2: Semantic Mapping */}
          <div className="flex">
            <div className="flex flex-col items-center mr-6">
              <div className="w-10 h-10 rounded-full bg-indigo-900/30 border border-indigo-500/30 flex items-center justify-center">
                <ChevronRight className="w-5 h-5 text-indigo-400" />
              </div>
              <div className="w-px h-full bg-gray-800 mt-2"></div>
            </div>
            <div className="pb-6">
              <h4 className="font-semibold text-lg text-white">Semantic Mapping Engine</h4>
              <p className="text-gray-400 text-sm mt-1 mb-3">Ledger matched against Global Mapping Registry.</p>
              <div className="flex items-center space-x-2 bg-indigo-950/30 text-indigo-200 py-2 px-4 rounded-lg border border-indigo-900">
                <Check className="w-4 h-4 text-emerald-400" />
                <span>Classified as <strong>{violation.rule_code} Candidate</strong></span>
                <span className="text-gray-500 text-sm ml-auto">Confidence: {violation.confidence_score}%</span>
              </div>
            </div>
          </div>

          {/* Step 3: Database Rule Engine */}
          <div className="flex">
            <div className="flex flex-col items-center mr-6">
              <div className="w-10 h-10 rounded-full bg-rose-900/30 border border-rose-500/30 flex items-center justify-center">
                <Scale className="w-5 h-5 text-rose-400" />
              </div>
            </div>
            <div>
              <h4 className="font-semibold text-lg text-white">Statutory Rule Engine V2</h4>
              <p className="text-gray-400 text-sm mt-1 mb-3">Live parameters pulled from Database Registry.</p>
              <div className="bg-gray-950 rounded-lg p-4 border border-rose-900/50">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-gray-500 text-xs uppercase mb-1">Legal Threshold</div>
                    <div className="font-mono text-white">₹{violation.threshold_used?.threshold?.toLocaleString('en-IN')}</div>
                  </div>
                  <div>
                    <div className="text-gray-500 text-xs uppercase mb-1">Condition</div>
                    <div className="font-mono text-white">{violation.threshold_used?.condition}</div>
                  </div>
                </div>
                <div className="mt-4 pt-4 border-t border-gray-800 text-rose-400 font-medium flex items-center">
                  <AlertCircle className="w-4 h-4 mr-2" />
                  Transaction Amount (₹{violation.violation_amount.toLocaleString('en-IN')}) exceeds legal threshold.
                </div>
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
