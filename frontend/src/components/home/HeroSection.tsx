import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ArrowRight, Zap } from "lucide-react";

const HeroSection = () => {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <section className="relative overflow-hidden bg-background pt-24 pb-16 lg:pt-32 lg:pb-24 border-b">
      {/* Background Grid & Noise */}
      <div className="absolute inset-0 dot-grid opacity-50 mix-blend-multiply dark:mix-blend-lighten pointer-events-none" />
      <div className="absolute inset-0 noise-overlay pointer-events-none" />
      
      {/* Glowing Orbs */}
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-primary/20 rounded-full blur-[120px] -translate-y-1/2 pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-accent/20 rounded-full blur-[120px] translate-y-1/2 pointer-events-none" />

      <div className="container mx-auto px-6 relative z-10 flex flex-col items-center justify-center text-center">
        
        <div className={`max-w-3xl space-y-8 stagger-children ${mounted ? 'animate-fade-in' : 'opacity-0'}`}>
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20 text-primary text-sm font-bold uppercase tracking-widest shadow-sm backdrop-blur-md mx-auto">
            <Zap className="w-4 h-4 fill-primary" />
            <span>Instant Automated Audit</span>
          </div>

          <h1 className="text-5xl sm:text-7xl font-black text-foreground leading-[1.1] tracking-tighter">
            Audit in <span className="gradient-text">Seconds.</span>
          </h1>

          <p className="text-xl sm:text-2xl text-muted-foreground font-medium leading-relaxed max-w-2xl mx-auto">
            Drop your ledger. We instantly flag risks, catch tax exceptions, and build your compliance reports.
          </p>

          <div className="flex justify-center pt-6">
            <Link to="/upload">
              <Button size="lg" className="btn-premium text-white font-black uppercase tracking-widest text-lg px-12 h-16 rounded-2xl w-full sm:w-auto shadow-2xl hover:scale-105 transition-transform duration-300">
                Upload Map Now
                <ArrowRight className="ml-3 w-6 h-6" />
              </Button>
            </Link>
          </div>
        </div>

      </div>
    </section>
  );
};

export default HeroSection;