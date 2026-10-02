import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { X, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { motion, AnimatePresence } from "framer-motion";

export const PolicyBanner = () => {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const hasAccepted = localStorage.getItem("assist_ca_policy_accepted");
    if (!hasAccepted) {
      setIsVisible(true);
    }
  }, []);

  const acceptPolicies = () => {
    localStorage.setItem("assist_ca_policy_accepted", "true");
    setIsVisible(false);
  };

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ y: 100, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 100, opacity: 0 }}
          transition={{ type: "spring", stiffness: 300, damping: 30 }}
          className="fixed bottom-4 left-4 right-4 md:left-auto md:right-8 md:bottom-8 md:max-w-md z-50"
        >
          <div className="bg-slate-900/95 backdrop-blur-xl border border-slate-700 p-5 rounded-2xl shadow-2xl">
            <button 
              onClick={() => setIsVisible(false)} 
              className="absolute top-3 right-3 text-slate-400 hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="flex gap-4 items-start">
              <div className="bg-indigo-500/20 p-2 rounded-xl shrink-0">
                <ShieldAlert className="w-5 h-5 text-indigo-400" />
              </div>
              <div className="space-y-3">
                <h4 className="text-white font-bold text-sm">Data Privacy & Processing</h4>
                <p className="text-slate-300 text-xs leading-relaxed">
                  By using Assist-CA, you agree to our <Link to="/privacy" className="text-indigo-400 font-medium hover:underline">Privacy Policy</Link> and Terms of Service. 
                  All files are processed in ephemeral memory and are never persistently stored or used for AI training.
                </p>
                <div className="flex gap-3 pt-1">
                  <Button 
                    onClick={acceptPolicies}
                    className="bg-indigo-500 hover:bg-indigo-600 text-white h-8 text-xs px-4 rounded-full"
                  >
                    I Accept
                  </Button>
                  <Link to="/privacy">
                    <Button variant="ghost" className="text-slate-300 hover:text-white hover:bg-slate-800 h-8 text-xs px-4 rounded-full">
                      Learn More
                    </Button>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
