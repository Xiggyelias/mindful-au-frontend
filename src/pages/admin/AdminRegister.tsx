import { useNavigate, Link } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AuthGlassCard,
  AuthPageShell,
  authCtaClass,
  authLinkClass,
  authWarningIconTileClass,
} from "@/components/auth/AuthPageShell";
import { resolveInstitutionName } from "@/lib/runtimeConfig";

const INSTITUTION_NAME = resolveInstitutionName();

const AdminRegister = () => {
  const navigate = useNavigate();

  return (
    <AuthPageShell backTo="/admin/login" badgeText={`Confidential · ${INSTITUTION_NAME}`}>
      <AuthGlassCard>
        <div className="text-center">
          <div className={authWarningIconTileClass}>
            <ShieldAlert className="h-6 w-6" strokeWidth={1.7} />
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground dark:text-white sm:text-[1.7rem]">
            Admin Access Required
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground dark:text-white/70">
            Self-service administrator registration is disabled.
          </p>
        </div>

        <div className="mt-6 space-y-4 text-center">
          <p className="text-sm leading-relaxed text-muted-foreground dark:text-white/70">
            Ask an existing administrator to provision your admin role through institutional
            account management.
          </p>
          <Button className={authCtaClass} onClick={() => navigate("/admin/login")}>
            Go To Admin Login
          </Button>
          <p className="border-t border-border/50 pt-4 text-sm text-muted-foreground dark:border-white/[0.1] dark:text-white/65">
            Need a different portal?{" "}
            <Link to="/" className={authLinkClass}>
              Return to home
            </Link>
          </p>
        </div>
      </AuthGlassCard>
    </AuthPageShell>
  );
};

export default AdminRegister;
