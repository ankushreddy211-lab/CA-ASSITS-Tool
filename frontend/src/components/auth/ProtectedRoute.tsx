import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { Loader2 } from "lucide-react";

export const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [isAuthorized, setIsAuthorized] = useState(false);

  useEffect(() => {
    const checkUserStatus = async () => {
      try {
        // 1. Force a server-side check. 
        // getSession() is too fast and trusts local data. 
        // getUser() actually asks the database "Does this ID still exist?"
        const { data: { user }, error } = await supabase.auth.getUser();

        if (error || !user) {
          // If the user was deleted from Supabase, this will trigger
          console.log("Unauthorized or Deleted User detected. Cleaning up...");
          await supabase.auth.signOut(); // Wipe the local storage junk
          setIsAuthorized(false);
          navigate("/login", { replace: true });
        } else {
          // User is valid and exists in the DB
          setIsAuthorized(true);
          setLoading(false);
        }
      } catch (err) {
        console.error("Auth check failed", err);
        navigate("/login", { replace: true });
      }
    };

    checkUserStatus();

    // 2. Listen for sign-out events from other tabs or session timeouts
    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) {
        setIsAuthorized(false);
        navigate("/login", { replace: true });
      }
    });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, [navigate]);

  // While checking the server, show a clean loading state
  if (loading) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-background">
        <div className="relative flex items-center justify-center">
          <Loader2 className="w-12 h-12 animate-spin text-primary opacity-20" />
          <Loader2 className="w-12 h-12 animate-spin text-primary absolute inset-0" style={{ animationDuration: '3s' }} />
        </div>
        <p className="mt-4 text-muted-foreground text-sm font-medium animate-pulse tracking-wide">
          VERIFYING AUDITOR ACCESS...
        </p>
      </div>
    );
  }

  // Only render the Dashboard content if the server confirmed the user is real
  return isAuthorized ? <>{children}</> : null;
};