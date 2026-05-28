import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";

// --- Pages ---
import Index from "./pages/Index";
import Dashboard from "./pages/Dashboard";
import UploadAudit from "./pages/UploadAudit"; 
import Pricing from "./pages/Pricing";
import Contact from "./pages/Contact";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import PDFPreview from "./pages/PDFPreview";
import NotFound from "./pages/NotFound";

// NEW: Importing your new pages
import AuditResults from "./pages/AuditResults";
import LedgerMapping from "./pages/LedgerMapping";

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
          {/* Layout removed from here because pages import it individually */}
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
              path="/upload" 
              element={<ProtectedRoute><UploadAudit /></ProtectedRoute>} 
            />

            {/* ADDED THESE TWO ROUTES TO STOP THE 404 */}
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

            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
};

export default App;