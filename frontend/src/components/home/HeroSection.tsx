import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ArrowRight, Zap, CheckCircle, ShieldCheck } from "lucide-react";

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

      <div className="container mx-auto px-6 relative z-10">
        <div className="grid lg:grid-cols-12 gap-16 items-center">
          
          {/* Left Content Column */}
          <div className={`lg:col-span-6 space-y-8 text-center lg:text-left stagger-children ${mounted ? 'animate-fade-in' : 'opacity-0'}`}>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-semibold uppercase tracking-wider shadow-sm backdrop-blur-md">
              <Zap className="w-4 h-4 fill-primary" />
              <span>Form 3CD Compliance Intelligence</span>
            </div>

            <h1 className="text-5xl sm:text-6xl lg:text-7xl font-black text-foreground leading-[1.05] tracking-tighter">
              Automate <br className="hidden lg:block" />
              <span className="gradient-text">Form 3CD</span> <br className="hidden lg:block" />
              Risk Review.
            </h1>

            <p className="text-lg md:text-xl text-muted-foreground max-w-xl mx-auto lg:mx-0 font-medium leading-relaxed">
              Upload ledger files and instantly identify statutory exceptions across Sections 40A(3), 40(a)(ia), 269SS, and 269ST for seamless tax compliance.
            </p>

            <div className="flex flex-col sm:flex-row gap-4 justify-center lg:justify-start pt-4">
              <Link to="/upload">
                <Button size="lg" className="btn-premium text-white font-bold uppercase tracking-widest text-sm px-8 h-14 rounded-xl w-full sm:w-auto">
                  Start Audit Analysis
                  <ArrowRight className="ml-3 w-5 h-5" />
                </Button>
              </Link>
            </div>

            {/* Trust Indicators */}
            <div className="pt-8 grid grid-cols-2 gap-y-4 gap-x-6 max-w-lg mx-auto lg:mx-0 border-t pt-8">
              {[
                "Designed for CAs",
                "Built for Indian Tax Laws",
                "Instant Exception Reports",
                "Private & Encrypted"
              ].map((trustText, i) => (
                <div key={i} className="flex items-center gap-2.5 text-foreground/80 text-xs font-semibold uppercase tracking-tight">
                  <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
                  {trustText}
                </div>
              ))}
            </div>
          </div>

          {/* Right Visual Column */}
          <div className={`lg:col-span-6 relative hidden lg:flex justify-center ${mounted ? 'animate-slide-up' : 'opacity-0'}`} style={{ animationDelay: '200ms' }}>
            <div className="relative w-full max-w-[640px]">
              {/* Premium Floating Card */}
              <div className="relative glass-card rounded-3xl shadow-card-hover border border-border/50 overflow-hidden animate-float">
                
                {/* Top Bar */}
                <div className="flex items-center justify-between px-6 py-4 border-b bg-muted/30 backdrop-blur-md">
                  <div>
                    <p className="text-[10px] font-black tracking-[0.2em] uppercase text-primary mb-1">
                      Platform Preview
                    </p>
                    <div className="flex gap-1.5">
                      <div className="w-2.5 h-2.5 rounded-full bg-destructive/80" />
                      <div className="w-2.5 h-2.5 rounded-full bg-warning/80" />
                      <div className="w-2.5 h-2.5 rounded-full bg-success/80" />
                    </div>
                  </div>
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 border border-primary/20">
                    <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                    <span className="text-[10px] font-bold text-primary uppercase tracking-wider">
                      Live Analysis
                    </span>
                  </div>
                </div>

                {/* Dashboard Image */}
                <div className="p-4 bg-muted/10">
                  <div className="rounded-xl overflow-hidden shadow-sm border border-border/50 bg-background/50">
                    <img
                      src="/screenshots/dashboard1.png"
                      alt="Dashboard Preview"
                      className="w-full object-cover"
                      style={{ aspectRatio: '16/10' }}
                    />
                  </div>
                </div>

                {/* Stat Grid */}
                <div className="grid grid-cols-3 border-t bg-muted/30 backdrop-blur-md">
                  <div className="p-5 text-center transition-colors hover:bg-muted/50 cursor-default">
                    <p className="text-2xl font-black text-foreground">40A(3)</p>
                    <p className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground mt-1">
                      Cash Limits
                    </p>
                  </div>
                  <div className="p-5 text-center border-x transition-colors hover:bg-muted/50 cursor-default">
                    <p className="text-2xl font-black text-foreground">269ST</p>
                    <p className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground mt-1">
                      Receipt Rules
                    </p>
                  </div>
                  <div className="p-5 text-center transition-colors hover:bg-muted/50 cursor-default">
                    <p className="text-2xl font-black text-foreground">3CD</p>
                    <p className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground mt-1">
                      Export Ready
                    </p>
                  </div>
                </div>
                
                {/* Glow Effect overlay */}
                <div className="absolute inset-0 rounded-3xl shadow-glow-primary pointer-events-none opacity-50" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;