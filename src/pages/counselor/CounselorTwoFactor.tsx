import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ShieldCheck, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AuthGlassCard,
  AuthPageShell,
  authAccentPillClass,
  authAccentTextClass,
  authCtaClass,
  authInfoIconTileClass,
  authInputClass,
  authLabelClass,
  authSecondaryBtnClass,
} from "@/components/auth/AuthPageShell";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { resolveInstitutionName } from "@/lib/runtimeConfig";
import { cn } from "@/lib/utils";

const INSTITUTION_NAME = resolveInstitutionName();

const CounselorTwoFactor = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    user,
    role,
    twoFactor,
    refreshTwoFactorStatus,
    setupTwoFactor,
    verifyTwoFactor,
    signOut,
  } = useAuth();

  const [code, setCode] = useState("");
  const [setupSecret, setSetupSecret] = useState("");
  const [setupUri, setSetupUri] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSettingUp, setIsSettingUp] = useState(false);

  const loginHomePath = useMemo(() => {
    return location.pathname.startsWith("/peer") ? "/peer/login" : "/counselor/login";
  }, [location.pathname]);

  const nextPath = useMemo(() => {
    return role === "peer_counselor" ? "/peer/dashboard" : "/counselor/dashboard";
  }, [role]);

  useEffect(() => {
    if (!user) {
      navigate(loginHomePath, { replace: true });
      return;
    }

    const loadStatus = async () => {
      const status = await refreshTwoFactorStatus();
      if (!status.required) {
        navigate(nextPath, { replace: true });
      }
    };

    void loadStatus();
  }, [loginHomePath, nextPath, navigate, refreshTwoFactorStatus, user]);

  const handleSetup = async () => {
    try {
      setIsSettingUp(true);
      const setup = await setupTwoFactor();
      setSetupSecret(setup.secret ?? "");
      setSetupUri(setup.otpauth_uri ?? "");
      toast.success("2FA secret generated. Add it to your authenticator app.");
    } catch (error: unknown) {
      const message =
        typeof error === "object" &&
        error !== null &&
        "response" in error &&
        typeof (error as { response?: { data?: { message?: unknown } } }).response?.data?.message ===
          "string"
          ? (error as { response: { data: { message: string } } }).response.data.message
          : "Failed to generate 2FA setup details.";
      toast.error(message);
    } finally {
      setIsSettingUp(false);
    }
  };

  const handleVerify = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!code.trim()) {
      toast.error("Enter the 6-digit code from your authenticator app.");
      return;
    }

    setIsLoading(true);
    const { error } = await verifyTwoFactor(code.trim());
    if (error) {
      toast.error(error.message || "Failed to verify authentication code.");
      setIsLoading(false);
      return;
    }

    toast.success("Two-factor verification complete.");
    navigate(nextPath, { replace: true });
    setIsLoading(false);
  };

  return (
    <AuthPageShell backTo={loginHomePath} badgeText={`Confidential · ${INSTITUTION_NAME}`}>
      <AuthGlassCard className="max-w-lg">
        <div className="text-center">
          <div className={authInfoIconTileClass}>
            <ShieldCheck className="h-6 w-6" strokeWidth={1.7} />
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground dark:text-white sm:text-[1.7rem]">
            Two-Factor Verification
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground dark:text-white/70">
            Secure sign-in requires a second verification step when enabled for your account.
          </p>
        </div>

        <div className="mt-6 space-y-5">
          {twoFactor.setupRequired && (
            <div className="space-y-3 rounded-2xl border border-border/60 bg-background/40 p-4 dark:border-white/[0.14] dark:bg-white/[0.04]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-medium text-foreground dark:text-white/90">
                  <KeyRound className={cn("h-4 w-4", authAccentTextClass)} />
                  Setup Required
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSetup}
                  disabled={isSettingUp}
                  className={cn("rounded-full px-4 text-xs font-semibold", authAccentPillClass)}
                >
                  {isSettingUp ? "Generating..." : "Generate Secret"}
                </Button>
              </div>
              {setupSecret && (
                <div className="space-y-1.5">
                  <p className="text-xs text-muted-foreground dark:text-white/65">
                    Add this secret in your authenticator app:
                  </p>
                  <code className="block break-all rounded-xl border border-border/60 bg-muted/60 px-3 py-2 text-sm text-foreground dark:border-white/[0.12] dark:bg-black/30 dark:text-white/90">
                    {setupSecret}
                  </code>
                </div>
              )}
              {setupUri && (
                <div className="space-y-1.5">
                  <p className="text-xs text-muted-foreground dark:text-white/65">
                    OTP URI (for QR generators):
                  </p>
                  <code className="block break-all rounded-xl border border-border/60 bg-muted/60 px-3 py-2 text-xs text-foreground dark:border-white/[0.12] dark:bg-black/30 dark:text-white/85">
                    {setupUri}
                  </code>
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleVerify} className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="totp-code" className={authLabelClass}>
                Authenticator Code
              </Label>
              <Input
                id="totp-code"
                className={`${authInputClass} text-center tracking-[0.22em]`}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\s+/g, ""))}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={8}
                placeholder="Enter 6-digit code"
                required
              />
            </div>
            <Button type="submit" className={authCtaClass} disabled={isLoading}>
              {isLoading ? "Verifying..." : "Verify and Continue"}
            </Button>
          </form>

          <Button
            type="button"
            variant="ghost"
            className={authSecondaryBtnClass}
            onClick={() => void signOut()}
          >
            Sign out
          </Button>
        </div>
      </AuthGlassCard>
    </AuthPageShell>
  );
};

export default CounselorTwoFactor;
