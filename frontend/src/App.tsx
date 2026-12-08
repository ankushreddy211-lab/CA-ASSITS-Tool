import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Suspense, lazy } from "react";

// --- Lazy Loaded Pages ---
const Index = lazy(() => import("./pages/Index"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const AuditResults = lazy(() => import("./pages/AuditResults"));
const UploadAudit = lazy(() => import("./pages/UploadAudit"));
const LedgerMapping = lazy(() => import("./pages/LedgerMapping"));
const Pricing = lazy(() => import("./pages/Pricing"));
const Contact = lazy(() => import("./pages/Contact"));
const PDFPreview = lazy(() => import("./pages/PDFPreview"));
const TallyImport = lazy(() => import("./pages/TallyImport"));
const NotFound = lazy(() => import("./pages/NotFound"));
const PrivacyPolicy = lazy(() => import("./pages/PrivacyPolicy"));
const queryClient = new QueryClient();

const App = () => {

  // We are not using Supabase anymore. The application is completely stateless and free forever!
  const loading = false;

  if (loading) {
    return (
      <div className="h-screen w-full flex items-center justify-center bg-slate-50">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Suspense fallback={
            <div className="h-screen w-full flex items-center justify-center bg-slate-50">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
          }>
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/pricing" element={<Pricing />} />
              <Route path="/contact" element={<Contact />} />

              <Route 
                path="/dashboard" 
                element={<Dashboard />} 
              />
              <Route 
                path="/audit-results/:reportId" 
                element={<AuditResults />} 
              />

              <Route 
                path="/upload" 
                element={<UploadAudit />} 
              />
              <Route 
                path="/tally-import" 
                element={<TallyImport />} 
              />
              {/* Direct Audit Results route */}
              {/* Clients routes removed */}
              <Route 
                path="/mapping/:id" 
                element={<LedgerMapping />} 
              />

              <Route 
                path="/results/:id" 
                element={<AuditResults />} 
              />

              <Route 
                path="/pdf-preview" 
                element={<PDFPreview />} 
              />
              <Route path="/privacy" element={<PrivacyPolicy />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
};

export default App;