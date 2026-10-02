import React from 'react';
import { getWorkflowStatusColor } from '../lib/formatters';

interface SnapshotState {
  stateName: string;
  snapshotId: string | null;
  timestamp: string | null;
  status: 'PENDING' | 'COMPLETED' | 'FAILED' | 'SKIPPED';
}

interface ExecutionTimelineProps {
  executionId: string;
  states: SnapshotState[];
}

/**
 * A pure rendering component that displays the execution lifecycle.
 * It is completely driven by the Workflow Execution Snapshot.
 */
export const ExecutionTimeline: React.FC<ExecutionTimelineProps> = ({ executionId, states }) => {
  return (
    <div className="flex flex-col space-y-4 p-6 bg-white border rounded-xl shadow-sm">
      <div className="flex justify-between items-center mb-4">
        <h3 className="text-lg font-bold text-gray-900">Audit Workflow Timeline</h3>
        <span className="text-xs font-mono bg-gray-100 text-gray-600 px-2 py-1 rounded">
          EXEC: {executionId}
        </span>
      </div>

      <div className="relative border-l-2 border-gray-200 ml-3">
        {states.map((state, idx) => (
          <div key={idx} className="mb-6 ml-6">
            <span className={`absolute flex items-center justify-center w-6 h-6 rounded-full -left-3 ring-4 ring-white ${getWorkflowStatusColor(state.status)}`}>
              {state.status === 'COMPLETED' ? '✓' : (state.status === 'FAILED' ? '✗' : '•')}
            </span>
            <h4 className="font-semibold text-gray-800">{state.stateName}</h4>
            <div className="text-sm text-gray-500 mt-1">
              {state.snapshotId ? (
                <span className="block font-mono text-xs">Snapshot: {state.snapshotId}</span>
              ) : (
                <span className="block italic">No snapshot generated</span>
              )}
              {state.timestamp && <span className="block">{state.timestamp}</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
