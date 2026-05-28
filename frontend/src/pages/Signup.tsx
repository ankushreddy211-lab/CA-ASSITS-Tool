import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { BarChart3, Eye, EyeOff, Loader2, MailCheck } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabase";

const Signup = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false); // Track if email was sent
  const [agreed, setAgreed] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (formData.password !== formData.confirmPassword) {
      toast({
        title: "Passwords don't match",
        description: "Please check your password entries.",
        variant: "destructive",
      });
      return;
    }

    if (!agreed) {
      toast({
        title: "Terms Required",
        description: "Please agree to the terms to continue.",
        variant: "destructive",
      });
      return;
    }

    setIsLoading(true);

    try {
      const { data, error } = await supabase.auth.signUp({
        email: formData.email,
        password: formData.password,
        options: {
          // Point this to your actual production or localhost URL
          emailRedirectTo: `${window.location.origin}/dashboard`,
          data: {
            full_name: formData.name,
          },
        },
      });

      if (error) throw error;

      // If session is null, it means email confirmation is pending
      if (data.user && !data.session) {
        setIsSuccess(true);
        toast({
          title: "Verification Email Sent",
          description: "Check your inbox to activate your account.",
        });
      } else if (data.session) {
        // If confirmation is OFF in Supabase, they log in immediately
        navigate("/dashboard");
      }
    } catch (error: any) {
      toast({
        title: "Signup failed",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  // 1. Success State UI
  if (isSuccess) {
    return (
      <div className="min-h-screen flex items-center justify-center p-8 bg-muted/30">
        <div className="w-full max-w-md p-8 bg-card rounded-xl border shadow-lg text-center space-y-6 animate-in fade-in zoom-in-95">
          <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mx-auto">
            <MailCheck className="w-10 h-10 text-primary" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-bold">Check your email</h1>
            <p className="text-muted-foreground">
              We've sent a verification link to <span className="text-foreground font-medium">{formData.email}</span>. 
              Click the link to finalize your CA workbench setup.
            </p>
          </div>
          <Button variant="outline" className="w-full" onClick={() => navigate("/login")}>
            Back to Login
          </Button>
        </div>
      </div>
    );
  }

  // 2. Original Form UI
  return (
    <div className="min-h-screen flex">
      <div className="hidden lg:flex flex-1 gradient-hero items-center justify-center p-8">
        <div className="max-w-md text-primary-foreground">
          <h2 className="text-4xl font-black mb-6 italic tracking-tighter">Assist-CA.</h2>
          <h3 className="text-2xl font-bold mb-4 italic">The Auditor's Intelligent Edge.</h3>
          <p className="text-primary-foreground/80 text-lg mb-8">
            Automating Section 269ST & 40A(3) compliance so you can focus on advisory, not data entry.
          </p>
          <div className="space-y-4">
            {["Bank-grade security", "Automated Tally/SAP ingestion", "Instant 3CD flagging"].map((feat) => (
              <div key={feat} className="flex items-center gap-3 bg-white/10 p-3 rounded-lg backdrop-blur-sm">
                <div className="w-5 h-5 rounded-full bg-white flex items-center justify-center text-primary text-[10px] font-bold">✓</div>
                <span className="font-medium">{feat}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-md space-y-8">
          <div className="text-center">
            <h1 className="text-3xl font-bold text-foreground tracking-tight">Create your account</h1>
            <p className="text-muted-foreground mt-2">Start your 14-day Professional trial</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="name">Full Name</Label>
              <Input id="name" name="name" placeholder="CA. Rahul Sharma" value={formData.name} onChange={handleChange} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="email">Office Email</Label>
              <Input id="email" name="email" type="email" placeholder="rahul@ca-firm.com" value={formData.email} onChange={handleChange} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Min. 8 characters"
                  value={formData.password}
                  onChange={handleChange}
                  required
                  minLength={8}
                />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirmPassword">Confirm Password</Label>
              <Input id="confirmPassword" name="confirmPassword" type="password" placeholder="Repeat password" value={formData.confirmPassword} onChange={handleChange} required />
            </div>
            
            <div className="flex items-start gap-3 pt-2">
              <Checkbox id="terms" checked={agreed} onCheckedChange={(checked) => setAgreed(checked === true)} />
              <Label htmlFor="terms" className="text-xs text-muted-foreground leading-normal">
                I understand that Assist-CA stores financial data securely and I agree to the <a href="#" className="text-primary hover:underline">Data Processing Addendum</a>.
              </Label>
            </div>

            <Button type="submit" className="w-full h-12 text-lg font-bold" disabled={isLoading}>
              {isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : "Sign Up"}
            </Button>
          </form>

          <p className="text-center text-sm text-muted-foreground">
            Already registered? <Link to="/login" className="text-primary font-bold hover:underline">Sign in here</Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Signup;