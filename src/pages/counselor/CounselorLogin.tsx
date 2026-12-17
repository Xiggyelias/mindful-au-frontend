import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Eye, EyeOff, Stethoscope } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AuthGlassCard,
  AuthPageShell,
  authCtaClass,
  authIconTileClass,
  authInputClass,
  authLabelClass,
  authLinkClass,
  authMutedLinkClass,
} from "@/components/auth/AuthPageShell";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { resolveInstitutionName } from "@/lib/runtimeConfig";

const INSTITUTION_NAME = resolveInstitutionName();

const CounselorLogin = () => {
  const navigate = useNavigate();
  const { user, role, twoFactor, signInWithEmail, signOut, isLoading: authLoading } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });

  useEffect(() => {
    if (user && (role === "counselor" || role === "peer_counselor") && twoFactor.required) {
      navigate(role === "peer_counselor" ? "/peer/2fa" : "/counselor/2fa", { replace: true });
      return;
    }

    if (user && role === "counselor") {
      navigate("/counselor/dashboard", { replace: true });
      return;
    }

    if (user && role === "peer_counselor") {
      navigate("/peer/dashboard", { replace: true });
    }
  }, [user, role, twoFactor.required, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    const {
      error,
      user: loggedInUser,
      twoFactorRequired,
      twoFactorSetupRequired,
    } = await signInWithEmail(formData.email.trim(), formData.password);

    if (error) {
      toast.error(error.message || "Failed to sign in");
      setIsLoading(false);
      return;
    }

    const hasStaffRole = loggedInUser?.roles?.some(
      (r) => (r.role === "counselor" || r.role === "peer_counselor") && r.approved
    );

    if (!hasStaffRole) {
      toast.error("Access denied. Staff privileges required.");
      setIsLoading(false);
      await signOut();
      return;
    }

    const isPeerCounselor = loggedInUser?.roles?.some(
      (r) => r.role === "peer_counselor" && r.approved
    );

    if (twoFactorRequired) {
      toast.success(
        twoFactorSetupRequired
          ? "Set up two-factor authentication to continue."
          : "Enter your two-factor verification code."
      );
      navigate(isPeerCounselor ? "/peer/2fa" : "/counselor/2fa", { replace: true });
      setIsLoading(false);
      return;
    }

    toast.success("Welcome back! Redirecting...");
    navigate(isPeerCounselor ? "/peer/dashboard" : "/counselor/dashboard", {
      replace: true,
    });
    setIsLoading(false);
  };

  return (
    <AuthPageShell badgeText={`Confidential · ${INSTITUTION_NAME}`} legalRole="counselor">
      <AuthGlassCard>
        <div className="text-center">
          <div className={authIconTileClass}>
            <Stethoscope className="h-6 w-6" strokeWidth={1.7} />
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground dark:text-white sm:text-[1.7rem]">
            Counselor Portal
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground dark:text-white/70">
            Sign in to access your counselor dashboard and client management
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-7 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email" className={authLabelClass}>
              Email Address
            </Label>
            <Input
              id="email"
              type="email"
              placeholder="Enter your email"
              className={authInputClass}
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="password" className={authLabelClass}>
              Password
            </Label>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                placeholder="Enter your password"
                className={`${authInputClass} pr-11`}
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                required
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-0 top-0 h-full px-3 text-muted-foreground hover:bg-transparent hover:text-foreground dark:text-white/60 dark:hover:text-white"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
            </div>
          </div>

          <Button
            type="submit"
            size="lg"
            className={`${authCtaClass} mt-2`}
            disabled={isLoading || authLoading}
          >
            {isLoading ? (
              <div className="flex items-center gap-2">
                <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24">
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                    fill="none"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  />
                </svg>
                Signing in...
              </div>
            ) : (
              "Sign In"
            )}
          </Button>
        </form>

        <div className="mt-6 space-y-2.5 border-t border-border/50 pt-5 text-center text-sm text-muted-foreground dark:border-white/[0.1] dark:text-white/65">
          <p>
            New staff counselor?{" "}
            <Link to="/counselor/register" className={authLinkClass}>
              Register here
            </Link>
          </p>
          <p>
            New peer counselor?{" "}
            <Link to="/counselor/register?role=peer_counselor" className={authLinkClass}>
              Register here
            </Link>
          </p>
          <p>
            Are you an admin?{" "}
            <Link to="/admin/login" className={authMutedLinkClass}>
              Admin Login
            </Link>
          </p>
        </div>
      </AuthGlassCard>
    </AuthPageShell>
  );
};

export default CounselorLogin;
