import { ReactNode, useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";
import { LegalConsentGate } from "@/components/legal/LegalConsentGate";

type AppRole = "admin" | "counselor" | "peer_counselor" | "student";

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: AppRole[];
  redirectTo?: string;
}

export const ProtectedRoute = ({ 
  children, 
  allowedRoles, 
  redirectTo = "/" 
}: ProtectedRouteProps) => {
  const { user, role, twoFactor, legalConsent, isLoading } = useAuth();
  const location = useLocation();
  
  // Track if this is the initial auth check - only show spinner on first load
  const [initialAuthChecked, setInitialAuthChecked] = useState(false);
  
  useEffect(() => {
    // Once isLoading becomes false, we've done the initial auth check
    if (!isLoading) {
      setInitialAuthChecked(true);
    }
  }, [isLoading]);
  
  // Show spinner only on initial auth check (first navigation)
  // After that, don't block navigation with spinner - just redirect if needed
  if (isLoading && !initialAuthChecked) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="h-12 w-12 rounded-full border-4 border-primary border-t-transparent animate-spin" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to={redirectTo} replace />;
  }

  if (allowedRoles) {
    if (!role) {
      return <Navigate to={redirectTo} replace />;
    }

    if (!allowedRoles.includes(role)) {
      // Redirect to appropriate dashboard based on role
      const dashboardMap: Record<AppRole, string> = {
        student: "/student/dashboard",
        counselor: "/counselor/dashboard",
        peer_counselor: "/peer/dashboard",
        admin: "/admin/dashboard",
      };
      return <Navigate to={dashboardMap[role] || "/"} replace />;
    }
  }

  const isCounselingRole = role === "counselor" || role === "peer_counselor";
  const isTwoFactorPage =
    location.pathname === "/counselor/2fa" || location.pathname === "/peer/2fa";
  if (isCounselingRole && twoFactor.required && !isTwoFactorPage) {
    const twoFactorPath = role === "peer_counselor" ? "/peer/2fa" : "/counselor/2fa";
    return <Navigate to={twoFactorPath} replace />;
  }

  // Outstanding legal agreements block every protected page, for new accounts and for people
  // who were already using the platform before a document existed or changed. Rendered in
  // place rather than redirected to, so the user cannot simply navigate around it, and so the
  // route they were heading for is still waiting once they agree. The API enforces the same
  // rule server-side — this is not the only line of defence.
  //
  // It is deliberately sequenced AFTER two-factor: a counsellor should finish proving who
  // they are before being asked to sign anything.
  if (legalConsent.required && !(isCounselingRole && twoFactor.required)) {
    return (
      <ErrorBoundary inline>
        <LegalConsentGate />
      </ErrorBoundary>
    );
  }

  return <ErrorBoundary inline>{children}</ErrorBoundary>;
};
