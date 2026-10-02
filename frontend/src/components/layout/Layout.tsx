import { ReactNode, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom"; // 👈 Required to track the reportId
import Navbar from "./Navbar";
import Footer from "./Footer";
import { supabase } from "@/lib/supabase";
import { PolicyBanner } from "@/components/ui/PolicyBanner";

interface LayoutProps {
  children: ReactNode;
  session?: any; 
}

const Layout = ({ children, session: propSession }: LayoutProps) => {
  const [internalSession, setInternalSession] = useState<any>(null);
  
  // 1. Get the current reportId from the URL address bar
  const [searchParams] = useSearchParams();
  const reportId = searchParams.get("reportId");

  // Use the session from props if available, otherwise use internal state
  const activeSession = propSession || internalSession;

  useEffect(() => {
    // Only fetch if session wasn't passed down from App.tsx
    if (!propSession) {
      supabase.auth.getSession().then(({ data: { session } }) => {
        setInternalSession(session);
      });

      const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
        setInternalSession(session);
      });

      return () => subscription.unsubscribe();
    }
  }, [propSession]);

  return (
    <div className="min-h-screen flex flex-col">
      {/* 2. We pass the reportId to the Navbar. 
        Even if session is null, the reportId helps maintain the state 
      */}
      <Navbar session={activeSession} currentReportId={reportId} />
      
      <main className="flex-1">
        {children}
      </main>
      
      <Footer />
      <PolicyBanner />
    </div>
  );
};

export default Layout;