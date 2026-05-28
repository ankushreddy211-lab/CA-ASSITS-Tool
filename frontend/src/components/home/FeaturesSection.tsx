import { Shield, FileText, BarChart3, Clock, Database, FileSpreadsheet } from "lucide-react";

const complianceFeatures = [
  {
     OrcIcon: Shield,
    title: "Statutory Risk Engine",
    description: "Algorithmic screening rules built to flag non-compliance parameters across Section 269ST, 40A(3), and domestic TDS provisions.",
  },
  {
    OrcIcon: FileText,
    title: "Audit Resolution Vault",
    description: "Append validation notes and working notes directly to flagged exceptions with secure state preservation.",
  },
  {
    OrcIcon: BarChart3,
    title: "Consolidated Register",
    description: "Centralized oversight view tracking aggregate turnover boundaries, processed exceptions, and tax risk metrics across client groups.",
  },
  {
    OrcIcon: Clock,
    title: "Optimized Review Timelines",
    description: "Bypass manual line-by-line spreadsheet vertical scanning. Surfaces exception parameters for partner-level validation instantly.",
  },
  {
    OrcIcon: Database,
    title: "Collaborative Review Workspace",
    description: "Multi-user access control mapping assignments cleanly across articled assistants, managers, and partners synchronously.",
  },
  {
    OrcIcon: FileSpreadsheet,
    title: "Professional Working Papers",
    description: "Generate compliant, structured executive summaries and technical documentation packs in standardized Excel and PDF configurations.",
  },
];

const FeaturesSection = () => {
  return (
    <section className="py-20 bg-background">
      <div className="container mx-auto px-4">
        
        {/* Authoritative Section Heading */}
        <div className="text-center max-w-2xl mx-auto mb-16">
          <h2 className="text-2xl md:text-4xl font-bold text-foreground mb-4 tracking-tight uppercase">
            Automated Tax Audit Review Engine
          </h2>
          <p className="text-base text-muted-foreground font-normal">
            Automate manual ledger processing gridlocks. Focus on professional risk validation and disclosure compilation.
          </p>
        </div>

        {/* Feature Presentation Grid */}
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {complianceFeatures.map((feat, index) => (
            <div
              key={index}
              className="group bg-card rounded-xl p-8 shadow-sm hover:shadow-md transition-all duration-300 border border-border hover:border-primary/20"
            >
              <div className="w-12 h-12 rounded-lg bg-primary/5 flex items-center justify-center mb-6 group-hover:bg-primary transition-colors duration-300">
                <feat.OrcIcon className="w-6 h-6 text-primary group-hover:text-white transition-colors" />
              </div>
              <h3 className="text-lg font-bold text-foreground mb-2 tracking-tight">
                {feat.title}
              </h3>
              <p className="text-muted-foreground leading-relaxed text-sm font-normal">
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