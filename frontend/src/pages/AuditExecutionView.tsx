import React from 'react';
import { formatDateTime } from '../lib/formatters';
import { ExecutionTimeline } from '../components/ExecutionTimeline';

interface AuditExecutionViewProps {
  executionData: any; // Typically fetched from /api/v1/audit/{execution_id}
}

/**
 * The Master Snapshot View. 
 * This page NEVER calculates data. It strictly locks the screen to the Snapshot Versions.
 */
export const AuditExecutionView: React.FC<AuditExecutionViewProps> = ({ executionData }) => {
  const meta = executionData.metadata;

  return (
    <div className="max-w-7xl mx-auto p-8 bg-gray-50 min-h-screen">
      <header className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Audit Execution Record</h1>
        <div className="flex space-x-6 text-sm text-gray-600 bg-white p-4 border rounded-lg shadow-sm">
          <div>
            <span className="block text-xs font-semibold text-gray-400 uppercase tracking-wider">Execution ID</span>
            <span className="font-mono">{meta.execution_id}</span>
          </div>
          <div>
            <span className="block text-xs font-semibold text-gray-400 uppercase tracking-wider">Generated At</span>
            <span>{formatDateTime(meta.timestamp)}</span>
          </div>
          <div>
            <span className="block text-xs font-semibold text-gray-400 uppercase tracking-wider">Timezone</span>
            <span className="font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded">{meta.timezone}</span>
          </div>
          <div>
            <span className="block text-xs font-semibold text-gray-400 uppercase tracking-wider">Engine Version</span>
            <span className="font-mono">{meta.version}</span>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        <div className="col-span-1">
          {/* Timeline binds purely to snapshot IDs returned by the API */}
          <ExecutionTimeline 
            executionId={meta.execution_id}
            states={executionData.data.workflow_states} 
          />
        </div>
        
        <div className="col-span-2 space-y-6">
          <div className="bg-white border rounded-xl p-6 shadow-sm">
            <h2 className="text-xl font-bold text-gray-800 mb-4">Immutable Snapshots</h2>
            <div className="grid grid-cols-2 gap-4">
              <div className="p-4 bg-gray-50 border rounded-lg">
                <span className="block font-semibold text-gray-700">Rules Snapshot</span>
                <span className="font-mono text-sm text-gray-500">{executionData.data.rule_execution_id}</span>
              </div>
              <div className="p-4 bg-gray-50 border rounded-lg">
                <span className="block font-semibold text-gray-700">Evidence Snapshot</span>
                <span className="font-mono text-sm text-gray-500">{executionData.data.evidence_snapshot_id}</span>
              </div>
              <div className="p-4 bg-gray-50 border rounded-lg">
                <span className="block font-semibold text-gray-700">Metrics Snapshot</span>
                <span className="font-mono text-sm text-gray-500">{executionData.data.metrics_snapshot_id}</span>
              </div>
              <div className="p-4 bg-gray-50 border rounded-lg">
                <span className="block font-semibold text-gray-700">Report Snapshot</span>
                <span className="font-mono text-sm text-gray-500">{executionData.data.report_manifest_id}</span>
              </div>
            </div>
            <div className="mt-6 p-4 bg-yellow-50 border-l-4 border-yellow-400 text-yellow-800 text-sm">
              <p><strong>Zero Hidden State:</strong> This view is permanently locked to the snapshot versions above. Local browser calculations are disabled.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
