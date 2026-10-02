import React, { useState } from 'react';
import { Upload, FileText, CheckCircle, Clock, ShieldAlert } from 'lucide-react';

export default function EnterpriseImportPage() {
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<'IDLE' | 'UPLOADING' | 'INGESTING' | 'MAPPING' | 'EVALUATING' | 'COMPLETE'>('IDLE');
  const [manifestId, setManifestId] = useState<string | null>(null);

  const handleUpload = async () => {
    if (!file) return;
    setStatus('UPLOADING');
    
    // Simulate the FormData payload hitting our new /api/v1/import endpoint
    const formData = new FormData();
    formData.append('file', file);
    formData.append('client_id', 'DEMO_CLIENT_123');
    formData.append('financial_year', '2023-2024');

    try {
        // In reality, this points to our FastAPI endpoint
        // const response = await fetch('http://localhost:8000/api/v1/import', { method: 'POST', body: formData, headers: {'Authorization': 'Bearer <JWT>'} });
        // const data = await response.json();
        
        // Mocking the async orchestrator pipeline for the UI presentation
        setTimeout(() => setStatus('INGESTING'), 1000);
        setTimeout(() => setStatus('MAPPING'), 2500);
        setTimeout(() => setStatus('EVALUATING'), 4000);
        setTimeout(() => {
            setStatus('COMPLETE');
            setManifestId('snap-manifest-xyz');
        }, 6000);
        
    } catch (error) {
        console.error("Upload failed", error);
    }
  };

  return (
    <div className="min-h-screen bg-gray-950 text-white p-10 font-sans">
      <div className="max-w-4xl mx-auto space-y-8">
        
        <div className="flex items-center justify-between border-b border-gray-800 pb-6">
          <div>
            <h1 className="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-indigo-500">
              FinCA Enterprise Audit
            </h1>
            <p className="text-gray-400 mt-2">Zero-Trust Statutory Tax Engine</p>
          </div>
          <ShieldAlert className="text-emerald-500 w-8 h-8" />
        </div>

        {/* Upload Zone */}
        {status === 'IDLE' && (
          <div className="border-2 border-dashed border-gray-800 rounded-xl p-16 text-center hover:border-indigo-500 transition-colors bg-gray-900/50">
            <Upload className="w-12 h-12 text-indigo-400 mx-auto mb-4" />
            <h3 className="text-xl font-semibold mb-2">Upload Tally XML Export</h3>
            <p className="text-gray-500 mb-6">Encrypted via AES-256. Stored in Isolated Tenant Vault.</p>
            <input 
              type="file" 
              accept=".xml" 
              className="hidden" 
              id="fileUpload" 
              onChange={(e) => setFile(e.target.files?.[0] || null)} 
            />
            <label htmlFor="fileUpload" className="cursor-pointer bg-indigo-600 hover:bg-indigo-700 px-6 py-3 rounded-lg font-medium transition-all">
              {file ? file.name : "Select File"}
            </label>
            
            {file && (
              <button 
                onClick={handleUpload}
                className="ml-4 bg-emerald-600 hover:bg-emerald-700 px-6 py-3 rounded-lg font-medium transition-all"
              >
                Execute Audit Pipeline
              </button>
            )}
          </div>
        )}

        {/* Orchestrator Loading State */}
        {status !== 'IDLE' && status !== 'COMPLETE' && (
          <div className="bg-gray-900 rounded-xl p-10 border border-gray-800 shadow-2xl">
            <h3 className="text-xl font-semibold mb-8 flex items-center">
              <Clock className="w-6 h-6 mr-3 text-indigo-400 animate-spin" />
              Executing Distributed Audit Pipeline...
            </h3>
            
            <div className="space-y-6">
              <Step label="Uploading to Secure Vault" isActive={status === 'UPLOADING'} isDone={['INGESTING', 'MAPPING', 'EVALUATING'].includes(status)} />
              <Step label="Ingestion Engine: Normalizing & Cryptographic Hashing" isActive={status === 'INGESTING'} isDone={['MAPPING', 'EVALUATING'].includes(status)} />
              <Step label="Mapping Engine: Semantic Classification against Registry" isActive={status === 'MAPPING'} isDone={status === 'EVALUATING'} />
              <Step label="Rule Engine V2: Statutory Tax Law Evaluation" isActive={status === 'EVALUATING'} isDone={false} />
            </div>
          </div>
        )}

        {/* Completion State */}
        {status === 'COMPLETE' && (
          <div className="bg-gradient-to-br from-gray-900 to-indigo-950 rounded-xl p-10 border border-indigo-500/30 shadow-2xl text-center">
            <CheckCircle className="w-16 h-16 text-emerald-500 mx-auto mb-4" />
            <h2 className="text-2xl font-bold text-white mb-2">Audit Execution Complete</h2>
            <p className="text-indigo-200 mb-6">Execution ID: {manifestId}</p>
            
            <div className="grid grid-cols-3 gap-6 mb-8 text-left">
              <StatCard label="Ledgers Mapped" value="342" />
              <StatCard label="Rules Evaluated" value="27" />
              <StatCard label="Violations Found" value="14" isAlert />
            </div>
            
            <button className="bg-indigo-600 hover:bg-indigo-700 px-8 py-3 rounded-lg font-medium shadow-lg shadow-indigo-900/20">
              View Audit Findings
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function Step({ label, isActive, isDone }: { label: string, isActive: boolean, isDone: boolean }) {
  return (
    <div className={`flex items-center ${isActive ? 'opacity-100' : isDone ? 'opacity-50' : 'opacity-20'}`}>
      <div className={`w-8 h-8 rounded-full flex items-center justify-center mr-4 ${isDone ? 'bg-emerald-500' : isActive ? 'bg-indigo-500 animate-pulse' : 'bg-gray-700'}`}>
        {isDone ? <CheckCircle className="w-5 h-5 text-white" /> : <div className="w-2 h-2 bg-white rounded-full" />}
      </div>
      <span className={`text-lg ${isActive ? 'text-indigo-300 font-medium' : 'text-gray-300'}`}>{label}</span>
    </div>
  );
}

function StatCard({ label, value, isAlert = false }: { label: string, value: string, isAlert?: boolean }) {
  return (
    <div className={`bg-gray-900/50 p-6 rounded-lg border ${isAlert ? 'border-rose-500/30' : 'border-gray-800'}`}>
      <div className="text-gray-400 text-sm font-medium mb-1">{label}</div>
      <div className={`text-3xl font-bold ${isAlert ? 'text-rose-400' : 'text-white'}`}>{value}</div>
    </div>
  );
}
