import { Shield, FileText, Zap } from "lucide-react";

const complianceFeatures = [
  {
    OrcIcon: Zap,
    title: "Catch Tax Violations Instantly",
    description: "Our rule-based engine flags non-compliance across Section 269ST, 40A(3), and TDS provisions the second you upload.",
  },
  {
    OrcIcon: Shield,
    title: "Skip the Spreadsheet Grind",
    description: "No more line-by-line scanning. We surface exactly what needs your attention, saving hours of manual review.",
  },
  {
    OrcIcon: FileText,
    title: "1-Click Ready Reports",
    description: "Generate compliant, structured executive summaries and technical documentation packs instantly.",
  },
];

const FeaturesSection = () => {
  return (
    <section className="py-20 bg-muted/20 border-t">
      <div className="container mx-auto px-4">
        
        <div className="text-center max-w-2xl mx-auto mb-16">
          <h2 className="text-3xl md:text-5xl font-black text-foreground mb-4 tracking-tighter uppercase">
            Work <span className="text-primary">Smarter.</span>
          </h2>
          <p className="text-lg text-muted-foreground font-medium">
            Focus on what matters. We handle the heavy lifting of ledger processing.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6 max-w-5xl mx-auto">
          {complianceFeatures.map((feat, index) => (
            <div
              key={index}
              className="group bg-card rounded-3xl p-8 shadow-sm hover:shadow-xl transition-all duration-300 border border-border hover:border-primary/20 text-center flex flex-col items-center"
            >
              <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mb-6 group-hover:scale-110 group-hover:bg-primary transition-all duration-300">
                <feat.OrcIcon className="w-8 h-8 text-primary group-hover:text-white transition-colors" />
              </div>
              <h3 className="text-xl font-black text-foreground mb-3 uppercase tracking-wide">
                {feat.title}
              </h3>
              <p className="text-muted-foreground leading-relaxed text-sm font-medium">
                {feat.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default FeaturesSection;