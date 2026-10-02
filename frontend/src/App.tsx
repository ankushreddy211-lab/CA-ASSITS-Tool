import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";

import { Suspense, lazy } from "react";

// --- Lazy Loaded Pages ---
const Index = lazy(() => import("./pages/Index"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const AuditResults = lazy(() => import("./pages/AuditResults"));
const UploadAudit = lazy(() => import("./pages/UploadAudit"));
const LedgerMapping = lazy(() => import("./pages/LedgerMapping"));
const BankUpload = lazy(() => import("./pages/BankUpload"));
const BankReconciliation = lazy(() => import("./pages/BankReconciliation"));
const TallyImport = lazy(() => import("./pages/TallyImport"));
const Pricing = lazy(() => import("./pages/Pricing"));
const Contact = lazy(() => import("./pages/Contact"));
const Login = lazy(() => import("./pages/Login"));
const Signup = lazy(() => import("./pages/Signup"));
const PDFPreview = lazy(() => import("./pages/PDFPreview"));
const NotFound = lazy(() => import("./pages/NotFound"));
const PrivacyPolicy = lazy(() => import("./pages/PrivacyPolicy"));
const GSTRUpload = lazy(() => import("./pages/GSTRUpload"));
const GSTReconciliation = lazy(() => import("./pages/GSTReconciliation"));
const Clients = lazy(() => import("./pages/Clients"));
const ClientDetails = lazy(() => import("./pages/ClientDetails"));

const queryClient = new QueryClient();

const App = () => {
  const [session, setSession] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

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
                path="/login" 
                element={session ? <Navigate to="/dashboard" replace /> : <Login />} 
              />
              <Route 
                path="/signup" 
                element={session ? <Navigate to="/dashboard" replace /> : <Signup />} 
              />

              <Route 
                path="/dashboard" 
                element={<ProtectedRoute><Dashboard /></ProtectedRoute>} 
              />
              <Route 
                path="/audit-results/:reportId" 
                element={<ProtectedRoute><AuditResults /></ProtectedRoute>} 
              />

              <Route 
                path="/upload" 
                element={<ProtectedRoute><UploadAudit /></ProtectedRoute>} 
              />
              <Route 
                path="/tally-import" 
                element={<ProtectedRoute><TallyImport /></ProtectedRoute>} 
              />
              <Route 
                path="/bank-upload/:reportId" 
                element={<ProtectedRoute><BankUpload /></ProtectedRoute>} 
              />

              <Route 
                path="/reconciliation/:reportId" 
                element={<ProtectedRoute><BankReconciliation /></ProtectedRoute>} 
              />
              <Route 
                path="/gst-upload/:reportId" 
                element={<ProtectedRoute><GSTRUpload /></ProtectedRoute>} 
              />
              <Route 
                path="/gst-reconciliation/:reportId" 
                element={<ProtectedRoute><GSTReconciliation /></ProtectedRoute>} 
              />
              <Route 
                path="/clients" 
                element={<ProtectedRoute><Clients /></ProtectedRoute>} 
              />
              <Route 
                path="/clients/:clientId" 
                element={<ProtectedRoute><ClientDetails /></ProtectedRoute>} 
              />

              <Route 
                path="/mapping/:id" 
                element={<ProtectedRoute><LedgerMapping /></ProtectedRoute>} 
              />

              <Route 
                path="/results/:id" 
                element={<ProtectedRoute><AuditResults /></ProtectedRoute>} 
              />

              <Route 
                path="/pdf-preview" 
                element={<ProtectedRoute><PDFPreview /></ProtectedRoute>} 
              />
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