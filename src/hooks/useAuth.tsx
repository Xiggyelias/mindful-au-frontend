import { useState, useEffect, ReactNode, useRef } from "react";
import { api, AUTH_EXPIRED_EVENT, getApiErrorMessage } from "@/lib/api";
import {
  AuthContext,
  DEFAULT_LEGAL_CONSENT_STATE,
  DEFAULT_TWO_FACTOR_STATE,
  useAuth,
  type AppRole,
  type AuthContextType,
  type AuthResult,
  type LoginPortal,
  type TwoFactorState,
  type User,
} from "@/hooks/authContext";
import { DEFAULT_LEGAL_CONSENT_STATE as LEGAL_DEFAULTS, type LegalConsentState } from "@/types/legal";
import type { LegalConsentValue as LegalConsentPayload } from "@/components/legal/LegalConsentFields";

const PRESENCE_PING_INTERVAL_MS = 20 * 1000;
const PRESENCE_MIN_GAP_MS = 10 * 1000;

/**
 * Re-exported so the ~50 existing `import { useAuth } from "@/hooks/useAuth"` call sites keep
 * working. The hook and the context itself live in `authContext.ts`, outside this module's
 * Fast Refresh boundary — see the comment there for why that separation matters.
 */
export { useAuth };
export type { AppRole, AuthContextType, AuthResult, LoginPortal, TwoFactorState, User };

const resolveRole = (user: User | null) => {
  if (!user?.roles?.length) {
    return null;
  }

  // Admin role should always take precedence across portals.
  const adminRole = user.roles.find((r) => r.approved && r.role === "admin")?.role;
  if (adminRole) {
    return adminRole;
  }

  const counselorRole = user.roles.find((r) => r.approved && r.role === "counselor")?.role;
  if (counselorRole) {
    return counselorRole;
  }

  const peerRole = user.roles.find((r) => r.approved && r.role === "peer_counselor")?.role;
  if (peerRole) {
    return peerRole;
  }

  const studentRole = user.roles.find((r) => r.approved && r.role === "student")?.role;
  return studentRole ?? null;
};

const toBool = (value: unknown): boolean => value === true || value === 1 || value === "1";

/**
 * Read the consent block out of a /me payload.
 *
 * Falls back to "nothing required" rather than "blocked" when the field is absent, so an
 * older backend (or one whose legal tables are not migrated yet) can never lock everyone out.
 */
const parseLegalConsentState = (payload: any): LegalConsentState => {
  const legal = payload?.legal;
  if (!legal || typeof legal !== "object") {
    return { ...LEGAL_DEFAULTS };
  }

  return {
    enforced: legal.enforced === true,
    required: legal.required === true,
    pending_documents: Array.isArray(legal.pending_documents) ? legal.pending_documents : [],
    accepted_versions:
      legal.accepted_versions && typeof legal.accepted_versions === "object"
        ? legal.accepted_versions
        : {},
    age_attestation_required: legal.age_attestation_required === true,
  };
};

const parseTwoFactorState = (payload: any): TwoFactorState => {
  if (!payload || typeof payload !== "object") {
    return { ...DEFAULT_TWO_FACTOR_STATE };
  }

  const enabled = toBool(payload.two_factor_enabled ?? payload.enabled);
  const required = toBool(payload.two_factor_required ?? payload.required);
  const setupRequired = toBool(payload.two_factor_setup_required ?? payload.setup_required);
  const verified = toBool(payload.two_factor_verified ?? payload.verified);
  const tokenVerified = toBool(payload.two_factor_token_verified ?? payload.token_verified);

  return {
    enabled,
    required,
    setupRequired,
    verified,
    tokenVerified,
  };
};

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [twoFactor, setTwoFactor] = useState<TwoFactorState>({ ...DEFAULT_TWO_FACTOR_STATE });
  const [legalConsent, setLegalConsent] = useState<LegalConsentState>({
    ...DEFAULT_LEGAL_CONSENT_STATE,
  });
  const [isLoading, setIsLoading] = useState(true);
  const presenceInFlightRef = useRef(false);
  const lastPresencePingAtRef = useRef(0);

  const refreshUser = async () => {
    if (!api.hasToken()) {
      setUser(null);
      setRole(null);
      setTwoFactor({ ...DEFAULT_TWO_FACTOR_STATE });
      setLegalConsent({ ...DEFAULT_LEGAL_CONSENT_STATE });
      return;
    }

    try {
      const userData = await api.getMe({ timeout_ms: 12000 });
      setUser(userData);
      const userRole = resolveRole(userData);
      setRole(userRole);
      setTwoFactor(parseTwoFactorState(userData));
      setLegalConsent(parseLegalConsentState(userData));
    } catch (error) {
      const status = Number((error as { response?: { status?: unknown } })?.response?.status);
      // Only sign the user out on genuine auth errors (401/403). Transient network or
      // timeout errors should not destroy an active session — the user may be offline briefly.
      if (status === 401 || status === 403) {
        setUser(null);
        setRole(null);
        setTwoFactor({ ...DEFAULT_TWO_FACTOR_STATE });
        setLegalConsent({ ...DEFAULT_LEGAL_CONSENT_STATE });
        api.clearToken();
      }
    }
  };

  /**
   * Pull consent state straight from the dedicated endpoint.
   *
   * Used right after the gate is submitted: it is cheaper than a full /me and it is the same
   * source the server middleware enforces against, so the client can never think it is clear
   * while the API still refuses writes.
   */
  const refreshLegalConsent = async (): Promise<LegalConsentState> => {
    if (!api.hasToken()) {
      const cleared = { ...DEFAULT_LEGAL_CONSENT_STATE };
      setLegalConsent(cleared);
      return cleared;
    }

    try {
      const state = await api.getLegalConsentStatus();
      const parsed = parseLegalConsentState({ legal: state });
      setLegalConsent(parsed);
      setUser((prev) => (prev ? { ...prev, legal: parsed, legal_consent_required: parsed.required } : prev));
      return parsed;
    } catch {
      // Leave the current state alone on a transient failure: optimistically clearing the
      // gate here would let the UI through while the API still blocks every write.
      return legalConsent;
    }
  };

  const markAssessmentComplete = () => {
    setUser((prev) => (prev ? { ...prev, needs_assessment: false } : prev));
  };

  useEffect(() => {
    let cancelled = false;

    const loadUser = async () => {
      try {
        if (!api.hasToken()) {
          return;
        }

        try {
          await Promise.race([
            api.ensureFreshToken(),
            new Promise<never>((_, reject) => {
              window.setTimeout(() => reject(new Error("token_refresh_timeout")), 15_000);
            }),
          ]);
        } catch {
          // Let refreshUser handle invalid or expired tokens consistently.
        }

        if (!cancelled) {
          await refreshUser();
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    void loadUser();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onAuthExpired = () => {
      setUser(null);
      setRole(null);
      setTwoFactor({ ...DEFAULT_TWO_FACTOR_STATE });
      setLegalConsent({ ...DEFAULT_LEGAL_CONSENT_STATE });
    };

    window.addEventListener(AUTH_EXPIRED_EVENT, onAuthExpired);
    return () => {
      window.removeEventListener(AUTH_EXPIRED_EVENT, onAuthExpired);
    };
  }, []);

  useEffect(() => {
    if (!user?.id) return;

    const pingPresence = async (force = false) => {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        return;
      }

      const now = Date.now();
      if (!force && now - lastPresencePingAtRef.current < PRESENCE_MIN_GAP_MS) {
        return;
      }
      if (presenceInFlightRef.current) {
        return;
      }

      presenceInFlightRef.current = true;
      try {
        await api.updatePresence();
        lastPresencePingAtRef.current = Date.now();
      } catch {
        // Presence updates are best-effort and should not interrupt auth UX.
      } finally {
        presenceInFlightRef.current = false;
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void pingPresence(true);
      }
    };

    void pingPresence(true);

    const intervalId = window.setInterval(() => {
      void pingPresence();
    }, PRESENCE_PING_INTERVAL_MS);

    const onFocus = () => {
      void pingPresence(true);
    };

    const onOnline = () => {
      void pingPresence(true);
    };

    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [user?.id]);

  useEffect(() => {
    if (!api.hasToken()) {
      return;
    }

    const refreshIfNeeded = async (minRemainingMs?: number) => {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        return;
      }

      try {
        await api.ensureFreshToken(minRemainingMs);
      } catch {
        // Expired-session handling is centralized in the API client.
      }
    };

    const intervalId = window.setInterval(() => {
      void refreshIfNeeded();
    }, 60 * 1000);

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void refreshIfNeeded(15 * 60 * 1000);
      }
    };

    const onFocus = () => {
      void refreshIfNeeded(15 * 60 * 1000);
    };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [user?.id]);

  const signInWithGoogle = async (portal?: LoginPortal) => {
    const base = api.getBaseUrl().replace(/\/+$/, '');
    const query = new URLSearchParams();
    if (portal) {
      query.set("portal", portal);
    }
    if (typeof window !== "undefined") {
      const frontendBaseUrl = new URL(import.meta.env.BASE_URL, window.location.origin).toString().replace(/\/+$/, "");
      query.set("frontend_url", frontendBaseUrl);
    }
    const queryString = query.toString();
    window.location.href = `${base}/auth/google${queryString ? `?${queryString}` : ""}`;
    return { error: null };
  };

  const completeOAuthLogin = async (token: string): Promise<AuthResult> => {
    try {
      api.setToken(token);
      const userData = await api.getMe({ timeout_ms: 12000 });
      setUser(userData);
      const userRole = resolveRole(userData);
      setRole(userRole);
      const twoFactorState = parseTwoFactorState(userData);
      setTwoFactor(twoFactorState);
      setLegalConsent(parseLegalConsentState(userData));

      if (!userRole) {
        api.clearToken();
        setUser(null);
        setRole(null);
        setTwoFactor({ ...DEFAULT_TWO_FACTOR_STATE });
        return { error: new Error("No authorized role was assigned to this account.") };
      }

      return {
        error: null,
        user: userData,
        role: userRole,
        twoFactorRequired: twoFactorState.required,
        twoFactorSetupRequired: twoFactorState.setupRequired,
      };
    } catch (error: any) {
      api.clearToken();
      setUser(null);
      setRole(null);
      setTwoFactor({ ...DEFAULT_TWO_FACTOR_STATE });

      let errorMessage = "Google sign-in failed. Please try again.";
      errorMessage = getApiErrorMessage(
        error,
        "Unable to complete Google sign-in. Please try again."
      );

      return { error: new Error(errorMessage) };
    }
  };

  const completeOAuthLoginWithTicket = async (ticket: string): Promise<AuthResult> => {
    try {
      const exchange = await api.exchangeGoogleLoginTicket(ticket);
      const token = String(exchange?.access_token || "").trim();
      if (!token) {
        return { error: new Error("Google sign-in ticket was invalid or expired.") };
      }

      return await completeOAuthLogin(token);
    } catch (error: any) {
      const errorMessage = getApiErrorMessage(
        error,
        "Unable to complete Google sign-in. Please try again."
      );
      return { error: new Error(errorMessage) };
    }
  };

  const signInWithEmail = async (email: string, password: string): Promise<AuthResult> => {
    try {
      const data = await api.login(email.trim(), password);

      if (data.access_token) {
        api.setToken(data.access_token);
      }

      let userData: User | null = data.user ?? null;
      if (!userData) {
        userData = await api.getMe({ timeout_ms: 12000 });
      }

      setUser(userData);
      const userRole = resolveRole(userData);
      setRole(userRole);
      const twoFactorState = parseTwoFactorState(data);
      setTwoFactor(twoFactorState);
      // The login response carries no consent block, so ask for it directly rather than
      // leaving the gate down until the next /me poll.
      void refreshLegalConsent();

      return {
        error: null,
        user: userData,
        role: userRole,
        twoFactorRequired: twoFactorState.required,
        twoFactorSetupRequired: twoFactorState.setupRequired,
      };
    } catch (error: any) {
      let errorMessage = "Login failed. Please check your credentials and try again.";

      if (error.response?.status === 422 || error.response?.status === 401) {
        if (error.response?.data?.message) {
          errorMessage = error.response.data.message;
        }
        if (error.response?.data?.errors) {
          const firstErrorKey = Object.keys(error.response.data.errors)[0];
          const firstError = error.response.data.errors[firstErrorKey];
          if (Array.isArray(firstError) && firstError.length > 0) {
            errorMessage = firstError[0];
          }
        }
      } else {
        errorMessage = getApiErrorMessage(
          error,
          "Login failed. Please check your credentials and try again."
        );
      }

      return { error: new Error(errorMessage) };
    }
  };

  const signUp = async (
    email: string,
    password: string,
    fullName: string,
    idNumber: string,
    role: AppRole,
    legal?: LegalConsentPayload
  ): Promise<AuthResult> => {
    try {
      const data = await api.register({
        email,
        password,
        full_name: fullName,
        id_number: idNumber,
        role,
        // The server refuses the registration outright unless every required agreement for
        // this role is present at its current version.
        ...(legal ?? {}),
      });

      if (data.access_token) {
        api.setToken(data.access_token);
      }

      let userData: User | null = data.user ?? null;
      if (!userData) {
        userData = await api.getMe({ timeout_ms: 12000 });
      }

      setUser(userData);
      const userRole = resolveRole(userData);
      setRole(userRole);
      setTwoFactor(parseTwoFactorState(data));
      setLegalConsent(parseLegalConsentState(userData ?? data));

      return { error: null, user: userData, role: userRole };
    } catch (error: any) {
      let errorMessage = "Registration failed. Please try again.";
      if (error.response?.data?.message) {
        errorMessage = error.response.data.message;
      } else if (error.response?.data?.errors) {
        const firstError = Object.values(error.response.data.errors)[0];
        errorMessage = Array.isArray(firstError) ? firstError[0] : String(firstError);
      } else {
        errorMessage = getApiErrorMessage(error, "Registration failed. Please try again.");
      }
      return { error: new Error(errorMessage) };
    }
  };

  const refreshTwoFactorStatus = async (): Promise<TwoFactorState> => {
    if (!api.hasToken()) {
      const next = { ...DEFAULT_TWO_FACTOR_STATE };
      setTwoFactor(next);
      return next;
    }

    try {
      const payload = await api.getTwoFactorStatus();
      const next = parseTwoFactorState(payload);
      setTwoFactor(next);
      return next;
    } catch {
      const next = { ...DEFAULT_TWO_FACTOR_STATE };
      setTwoFactor(next);
      return next;
    }
  };

  const setupTwoFactor = async () => {
    const payload = await api.setupTwoFactor();
    await refreshTwoFactorStatus();
    return payload;
  };

  const verifyTwoFactor = async (code: string): Promise<{ error: Error | null }> => {
    try {
      await api.verifyTwoFactor(code);
      await refreshUser();
      await refreshTwoFactorStatus();
      return { error: null };
    } catch (error) {
      const message = getApiErrorMessage(error, "Two-factor verification failed.");
      return { error: new Error(message) };
    }
  };

/* eslint-disable react-refresh/only-export-components */
  const signOut = async () => {
    // Make logout responsive even if backend is slow/unreachable.
    const logoutRequest = api.logout().catch(() => {
      // Logout failures are logged server-side; ignore client error.
    });

    setUser(null);
    setRole(null);
    setTwoFactor({ ...DEFAULT_TWO_FACTOR_STATE });
    setLegalConsent({ ...DEFAULT_LEGAL_CONSENT_STATE });
    api.clearToken();

    void logoutRequest;

    try {
      const { clearAllChatSessionSecrets } = await import("@/lib/chatSessionKeys");
      await clearAllChatSessionSecrets();
    } catch {
      /* ignore */
    }

    // Clear RSA device keys from IndexedDB
    try {
      const { clearDeviceKeyPair } = await import("@/lib/encryption");
      await clearDeviceKeyPair();
    } catch {
      /* ignore */
    }
  };

  return (
    <AuthContext.Provider value={{
      user,
      role,
      twoFactor,
      legalConsent,
      isLoading,
      signInWithGoogle,
      signInWithEmail,
      signUp,
      completeOAuthLogin,
      completeOAuthLoginWithTicket,
      refreshUser,
      markAssessmentComplete,
      refreshTwoFactorStatus,
      setupTwoFactor,
      verifyTwoFactor,
      refreshLegalConsent,
      signOut,
    }}>
      {children}
    </AuthContext.Provider>
  );
};
