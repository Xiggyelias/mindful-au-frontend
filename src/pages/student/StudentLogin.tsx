import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { GraduationCap } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AuthGlassCard,
  AuthPageShell,
  authCtaClass,
  authIconTileClass,
} from "@/components/auth/AuthPageShell";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { getStudentHomePath } from "@/lib/studentRoutes";
import { resolveInstitutionEmailDomain, resolveInstitutionName } from "@/lib/runtimeConfig";

const INSTITUTION_EMAIL_DOMAIN = resolveInstitutionEmailDomain();
const INSTITUTION_NAME = resolveInstitutionName();

const StudentLogin = () => {
  const navigate = useNavigate();
  const { user, role, signInWithGoogle, isLoading: authLoading } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!user || !role) return;

    if (role === "admin") {
      navigate("/admin/dashboard", { replace: true });
      return;
    }

    if (role === "counselor") {
      navigate("/counselor/dashboard", { replace: true });
      return;
    }

    if (role === "peer_counselor") {
      navigate("/peer/dashboard", { replace: true });
      return;
    }

    navigate(getStudentHomePath(user), { replace: true });
  }, [navigate, role, user]);

  const handleGoogleSignIn = async () => {
    setIsSubmitting(true);
    const { error } = await signInWithGoogle("student");
    if (error) {
      toast.error(error.message || "Unable to start Google sign-in.");
      setIsSubmitting(false);
    }
  };

  return (
    <AuthPageShell badgeText={`Confidential · ${INSTITUTION_NAME}`} legalRole="student">
      <AuthGlassCard>
        <div className="text-center">
          <div className={authIconTileClass}>
            <GraduationCap className="h-6 w-6" strokeWidth={1.7} />
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground dark:text-white sm:text-[1.7rem]">
            Student &amp; Staff Portal
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground dark:text-white/70">
            Students and staff can sign in with official university Google accounts.
          </p>
        </div>

        <div className="mt-7 space-y-4">
          <Button
            type="button"
            className={authCtaClass}
            size="lg"
            onClick={handleGoogleSignIn}
            disabled={isSubmitting || authLoading}
          >
            {isSubmitting || authLoading ? "Redirecting..." : "Continue with Google"}
          </Button>

          <p className="text-center text-xs leading-relaxed text-muted-foreground dark:text-white/60">
            Only institutional accounts are allowed (for example:{" "}
            <code className="rounded bg-muted/60 px-1.5 py-0.5 text-foreground dark:bg-white/[0.08] dark:text-white/85">
              @{INSTITUTION_EMAIL_DOMAIN}
            </code>
            ).
          </p>
        </div>
      </AuthGlassCard>
    </AuthPageShell>
  );
};

export default StudentLogin;
