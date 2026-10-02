import { useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom"; // 👈 Added useSearchParams
import { Button } from "@/components/ui/button";
import { Menu, X, BarChart3, LogOut } from "lucide-react";
import { supabase } from "@/lib/supabase";

interface NavbarProps {
  session?: any; 
  currentReportId?: string | null; // 👈 Added optional prop
}

const Navbar = ({ session }: NavbarProps) => { 
  const [isOpen, setIsOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams(); // 👈 Get current URL params
  
  // Get reportId from URL or fallback to empty string
  const reportId = searchParams.get("reportId");

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setIsOpen(false);
    navigate("/login");
  };

  const isActive = (path: string) => location.pathname === path;

  // Function to build links that preserve the reportId
  const getLinkWithId = (path: string) => {
    return reportId ? `${path}?reportId=${reportId}` : path;
  };

  const navLinks = [
    { name: "Home", path: "/" },
    { name: "Clients", path: "/clients" },
    { name: "Dashboard", path: "/dashboard" },
    { name: "Pricing", path: "/pricing" },
    { name: "Contact", path: "/contact" },
  ];

  return (
    <nav className="sticky top-0 z-50 bg-card/95 backdrop-blur-md shadow-navbar border-b border-border/50">
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-between h-16">
          {/* Logo - Now preserves ID */}
          <Link to={getLinkWithId("/")} className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-lg gradient-hero flex items-center justify-center">
              <BarChart3 className="w-6 h-6 text-white" />
            </div>
            <span className="text-xl font-bold text-foreground tracking-tight">Assist-CA</span>
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden md:flex items-center gap-8">
            {navLinks.map((link) => (
              <Link
                key={link.path}
                to={getLinkWithId(link.path)} // 👈 Uses helper to keep ID
                className={`text-sm font-medium transition-all hover:text-primary ${
                  isActive(link.path) ? "text-primary" : "text-muted-foreground"
                }`}
              >
                {link.name}
              </Link>
            ))}
          </div>

          {/* Desktop CTA / Auth State */}
          <div className="hidden md:flex items-center gap-4">
            {session ? (
              <div className="flex items-center gap-3">
                <span className="text-xs text-muted-foreground hidden lg:inline-block">
                  {session.user?.email}
                </span>
                <Button variant="destructive" size="sm" onClick={handleLogout} className="gap-2">
                  <LogOut className="w-4 h-4" /> Logout
                </Button>
              </div>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="outline" size="sm">Login</Button>
                </Link>
                <Link to="/signup">
                  <Button size="sm" className="gradient-hero border-none text-white shadow-lg">Start Free Trial</Button>
                </Link>
              </>
            )}
          </div>

          {/* Mobile Menu Button */}
          <button className="md:hidden p-2" onClick={() => setIsOpen(!isOpen)}>
            {isOpen ? <X /> : <Menu />}
          </button>
        </div>

        {/* Mobile Navigation */}
        {isOpen && (
          <div className="md:hidden py-4 border-t border-border animate-in slide-in-from-top-5">
            <div className="flex flex-col gap-2">
              {navLinks.map((link) => (
                <Link
                  key={link.path}
                  to={getLinkWithId(link.path)} // 👈 Uses helper to keep ID
                  className={`text-sm font-medium p-3 rounded-md ${
                    isActive(link.path) ? "bg-primary/10 text-primary" : "text-muted-foreground"
                  }`}
                  onClick={() => setIsOpen(false)}
                >
                  {link.name}
                </Link>
              ))}
              
              <div className="pt-4 mt-2 border-t flex flex-col gap-3">
                {session ? (
                  <Button variant="destructive" className="w-full justify-start" onClick={handleLogout}>
                    <LogOut className="w-4 h-4 mr-2" /> Logout
                  </Button>
                ) : (
                  <>
                    <Link to="/login" onClick={() => setIsOpen(false)}>
                      <Button variant="outline" className="w-full">Login</Button>
                    </Link>
                    <Link to="/signup" onClick={() => setIsOpen(false)}>
                      <Button className="w-full">Start Free Trial</Button>
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </nav>
  );
};

export default Navbar;