import { useState } from "react";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import { Eye, EyeOff, Stethoscope, Users } from "lucide-react";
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
} from "@/components/auth/AuthPageShell";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import {
  LegalConsentFields,
  type LegalConsentValue,
} from "@/components/legal/LegalConsentFields";
import { resolveInstitutionName } from "@/lib/runtimeConfig";
import { cn } from "@/lib/utils";

const INSTITUTION_NAME = resolveInstitutionName();

const CounselorRegister = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { signUp, isLoading: authLoading } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [legalConsent, setLegalConsent] = useState<LegalConsentValue>({
    accepted_documents: [],
  });
  const [legalComplete, setLegalComplete] = useState(false);
  const initialRole =
    searchParams.get("role") === "peer_counselor" ? "peer_counselor" : "counselor";
  const [role, setRole] = useState<"counselor" | "peer_counselor">(initialRole);
  const [formData, setFormData] = useState({
    idNumber: "",
    fullName: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const isPeerCounselor = role === "peer_counselor";
  const idLabel = isPeerCounselor ? "Student ID Number" : "Staff ID Number";
  const loginPath = isPeerCounselor ? "/peer/login" : "/counselor/login";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.fullName.trim()) {
      toast.error("Full name is required");
      return;
    }

    if (!formData.idNumber.trim()) {
      toast.error(isPeerCounselor ? "Student ID is required" : "Staff ID is required");
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }

    if (formData.password.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }

    if (!legalComplete) {
      toast.error("Please read and accept the agreements, and confirm your age, to continue");
      return;
    }

    setIsLoading(true);

    const { error } = await signUp(
      formData.email,
      formData.password,
      formData.fullName.trim(),
      formData.idNumber.trim(),
      role,
      legalConsent
    );

    if (error) {
      if (error.message.includes("already registered")) {
        toast.error("This email is already registered. Please sign in instead.");
      } else {
        toast.error(error.message || "Failed to create account");
      }
    } else {
      toast.success("Registration submitted! Please wait for admin approval.");
      navigate(loginPath);
    }

    setIsLoading(false);
  };

  const RoleIcon = isPeerCounselor ? Users : Stethoscope;

  return (
    <AuthPageShell
      backTo={loginPath}
      backLabel="Back to Login"
      badgeText={`Confidential · ${INSTITUTION_NAME}`}
      legalRole={role}
    >
      <AuthGlassCard className="max-w-lg">
        <div className="text-center">
          <div className={authIconTileClass}>
            <RoleIcon className="h-6 w-6" strokeWidth={1.7} />
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground dark:text-white sm:text-[1.7rem]">
            {isPeerCounselor ? "Register as Peer Counselor" : "Register as Staff Counselor"}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground dark:text-white/70">
            Create your account to start helping students
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div className="space-y-2">
            <Label className={authLabelClass}>Account Type</Label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRole("counselor")}
                className={cn(
                  "h-10 rounded-full border text-sm font-medium transition-all duration-200",
                  role === "counselor"
                    ? "border-transparent bg-gradient-to-r from-[#f0746e] to-[#dc3d48] text-white shadow-[0_0_20px_-6px_rgba(240,104,104,0.7)]"
                    : "border-border/70 bg-background/50 text-muted-foreground hover:bg-muted dark:border-white/[0.16] dark:bg-white/[0.06] dark:text-white/75 dark:hover:bg-white/[0.12] dark:hover:text-white"
                )}
              >
                Staff Counselor
              </button>
              <button
                type="button"
                onClick={() => setRole("peer_counselor")}
                className={cn(
                  "h-10 rounded-full border text-sm font-medium transition-all duration-200",
                  role === "peer_counselor"
                    ? "border-transparent bg-gradient-to-r from-[#f0746e] to-[#dc3d48] text-white shadow-[0_0_20px_-6px_rgba(240,104,104,0.7)]"
                    : "border-border/70 bg-background/50 text-muted-foreground hover:bg-muted dark:border-white/[0.16] dark:bg-white/[0.06] dark:text-white/75 dark:hover:bg-white/[0.12] dark:hover:text-white"
                )}
              >
                Peer Counselor
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="idNumber" className={authLabelClass}>
              {idLabel}
            </Label>
            <Input
              id="idNumber"
              type="text"
              placeholder={isPeerCounselor ? "Enter your student ID" : "Enter your staff ID"}
              className={authInputClass}
              value={formData.idNumber}
              onChange={(e) => setFormData({ ...formData, idNumber: e.target.value })}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="fullName" className={authLabelClass}>
              Full Name
            </Label>
            <Input
              id="fullName"
              type="text"
              placeholder="Enter your full name"
              className={authInputClass}
              value={formData.fullName}
              onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="email" className={authLabelClass}>
              Email Address
            </Label>
            <Input
              id="email"
              type="email"
              placeholder="Enter your institutional email"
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
                placeholder="Create a password"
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

          <div className="space-y-2">
            <Label htmlFor="confirmPassword" className={authLabelClass}>
              Confirm Password
            </Label>
            <Input
              id="confirmPassword"
              type="password"
              placeholder="Confirm your password"
              className={authInputClass}
              value={formData.confirmPassword}
              onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
              required
            />
          </div>

          <LegalConsentFields
            role={role}
            onChange={(value, complete) => {
              setLegalConsent(value);
              setLegalComplete(complete);
            }}
          />

          <Button
            type="submit"
            size="lg"
            className={`${authCtaClass} mt-2`}
            disabled={isLoading || authLoading || !legalComplete}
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
                Creating Account...
              </div>
            ) : (
              "Create Account"
            )}
          </Button>
        </form>

        <p className="mt-6 border-t border-border/50 pt-5 text-center text-sm text-muted-foreground dark:border-white/[0.1] dark:text-white/65">
          Already have an account?{" "}
          <Link to={loginPath} className={authLinkClass}>
            Sign in
          </Link>
        </p>
      </AuthGlassCard>
    </AuthPageShell>
  );
};

export default CounselorRegister;
