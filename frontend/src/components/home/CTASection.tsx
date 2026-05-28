import { useEffect, useState } from "react";
import {
  Shield,
  FileText,
  BarChart3,
  Clock,
  Users,
  Lock,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

const features = [
  {
    icon: Shield,
    title: "Statutory Risk Analysis",
    description:
      "Automatic detection of Section 269ST, 40A(3), and other compliance breaches with structured risk categorization.",
  },
  {
    icon: FileText,
    title: "Professional PDF Reports",
    description:
      "Generate structured audit reports instantly for review, documentation, and client submissions.",
  },
  {
    icon: BarChart3,
    title: "Centralized Audit Dashboard",
    description:
      "Track turnover, flagged entries, disallowance exposure, and compliance observations from a single workspace.",
  },
  {
    icon: Clock,
    title: "Reduce Manual Review Time",
    description:
      "Automate repetitive ledger scrutiny so audit teams can focus on verification and final reporting.",
  },
  {
    icon: Users,
    title: "Team Collaboration",
    description:
      "Enable multi-user audit workflows with shared access, review tracking, and synchronized updates.",
  },
  {
    icon: Lock,
    title: "Enterprise-Grade Security",
    description:
      "Client financial records are protected using encrypted storage and secure access controls.",
  },
];

const screenshots = [
  "/screenshots/csv.png",
  "/screenshots/dashboard1.png",
  "/screenshots/dashboard2.png",
  "/screenshots/dashboard3.png",
  "/screenshots/reportpdf1.png",
  "/screenshots/summary1.png",
  "/screenshots/summary2.png",
  "/screenshots/summary3.png",
];
const FeaturesSection = () => {
  const [currentSlide, setCurrentSlide] = useState(0);

  // Auto Rotate
  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentSlide((prev) =>
        prev === screenshots.length - 1 ? 0 : prev + 1
      );
    }, 3500);

    return () => clearInterval(interval);
  }, []);

  const nextSlide = () => {
    setCurrentSlide((prev) =>
      prev === screenshots.length - 1 ? 0 : prev + 1
    );
  };

  const prevSlide = () => {
    setCurrentSlide((prev) =>
      prev === 0 ? screenshots.length - 1 : prev - 1
    );
  };

  return (
    <section className="py-20 bg-background">
      <div className="container mx-auto px-4">
        {/* Screenshot Carousel Header */}
<div className="text-center max-w-3xl mx-auto mb-8">
  <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-primary/20 bg-primary/5 text-primary text-sm font-medium mb-4">
    LIVE PLATFORM PREVIEW
  </div>

  <h3 className="text-2xl md:text-3xl font-bold text-foreground mb-3">
    See How Assist-CA Works in Real Audit Scenarios
  </h3>

  <p className="text-muted-foreground text-base md:text-lg">
    From ledger uploads to clause-wise risk detection and professional
    audit exports — everything is structured for faster statutory reviews.
  </p>
</div>

{/* Screenshot Carousel */}
<div className="relative mb-20">
  <div className="relative overflow-hidden rounded-3xl border border-border shadow-2xl bg-card">
    <img
      src={screenshots[currentSlide]}
      alt="Assist-CA Dashboard Preview"
      className="w-full max-h-[620px] object-contain bg-background transition-all duration-700"
    />

    {/* Overlay */}
    <div className="absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-transparent" />
  </div>

  {/* Left Arrow */}
  <button
    onClick={prevSlide}
    className="absolute top-1/2 -translate-y-1/2 left-4 bg-background/80 backdrop-blur-sm border border-border rounded-full p-3 shadow-md hover:scale-105 transition"
  >
    <ChevronLeft className="w-5 h-5 text-foreground" />
  </button>

  {/* Right Arrow */}
  <button
    onClick={nextSlide}
    className="absolute top-1/2 -translate-y-1/2 right-4 bg-background/80 backdrop-blur-sm border border-border rounded-full p-3 shadow-md hover:scale-105 transition"
  >
    <ChevronRight className="w-5 h-5 text-foreground" />
  </button>

  {/* Dots */}
  <div className="flex justify-center gap-2 mt-5">
    {screenshots.map((_, index) => (
      <button
        key={index}
        onClick={() => setCurrentSlide(index)}
        className={`h-2 rounded-full transition-all duration-300 ${
          currentSlide === index
            ? "w-8 bg-primary"
            : "w-2 bg-muted"
        }`}
      />
    ))}
  </div>
</div>

        {/* Features Grid */}
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
          {features.map((feature, index) => (
            <div
              key={index}
              className="group bg-card rounded-2xl p-6 shadow-sm hover:shadow-xl transition-all duration-300 border border-border hover:border-primary/20"
            >
              <div className="w-12 h-12 rounded-xl gradient-hero flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <feature.icon className="w-6 h-6 text-primary-foreground" />
              </div>

              <h3 className="text-xl font-semibold text-foreground mb-2">
                {feature.title}
              </h3>

              <p className="text-muted-foreground leading-relaxed">
                {feature.description}
              </p>
            </div>
          ))}
        </div>

        {/* CTA */}
        <div className="text-center mt-16">
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <button className="px-6 py-3 rounded-xl bg-primary text-primary-foreground font-medium shadow-lg hover:opacity-90 transition">
              Start Compliance Review
            </button>

            <button className="px-6 py-3 rounded-xl border border-border bg-card hover:bg-muted transition font-medium">
              View Sample Audit Pack
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};

export default FeaturesSection;
