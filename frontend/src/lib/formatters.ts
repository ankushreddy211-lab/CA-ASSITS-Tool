/**
 * FinCA Global Formatting Engine
 * 
 * Rules:
 * 1. Absolutely zero components are allowed to format their own currencies, dates, or severities.
 * 2. If a new format is needed, it must be added here and reviewed.
 */

// 1. Currency Formatting (Indian Rupee)
export const formatCurrency = (amount: number): string => {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  }).format(amount);
};

// 2. Percentage Formatting
export const formatPercentage = (value: number, decimals: number = 2): string => {
  return new Intl.NumberFormat('en-IN', {
    style: 'percent',
    maximumFractionDigits: decimals,
  }).format(value / 100);
};

// 3. Immutable Date / Time Formatting (Standardized to UTC/IST)
export const formatDateTime = (isoString: string): string => {
  const date = new Date(isoString);
  return new Intl.DateTimeFormat('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(date);
};

// 4. Confidence & Quality Scores
export const formatScore = (score: number): { text: string; colorClass: string } => {
  if (score >= 95) return { text: `${score.toFixed(1)}%`, colorClass: 'text-green-600 bg-green-50' };
  if (score >= 80) return { text: `${score.toFixed(1)}%`, colorClass: 'text-yellow-600 bg-yellow-50' };
  return { text: `${score.toFixed(1)}%`, colorClass: 'text-red-600 bg-red-50' };
};

// 5. Validation Severities
export const getSeverityColor = (severity: 'INFO' | 'WARNING' | 'ERROR' | 'FATAL'): string => {
  switch (severity) {
    case 'FATAL': return 'bg-red-600 text-white border-red-800';
    case 'ERROR': return 'bg-red-100 text-red-800 border-red-200';
    case 'WARNING': return 'bg-yellow-100 text-yellow-800 border-yellow-200';
    case 'INFO': return 'bg-blue-100 text-blue-800 border-blue-200';
    default: return 'bg-gray-100 text-gray-800 border-gray-200';
  }
};

// 6. Workflow Status
export const getWorkflowStatusColor = (status: string): string => {
  if (status === 'LOCKED' || status === 'ARCHIVED') return 'bg-purple-100 text-purple-800';
  if (status === 'FAILED') return 'bg-red-100 text-red-800';
  if (status.includes('COMPLETED') || status === 'VERIFIED') return 'bg-green-100 text-green-800';
  return 'bg-blue-100 text-blue-800 animate-pulse'; // In Progress
};
