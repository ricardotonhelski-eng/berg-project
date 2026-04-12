import { createContext, useContext, useEffect, useMemo, useState } from "react";

import { apiRequest } from "./api";
import type { AuthResponse, ProfessionalProfile } from "./types";

const TOKEN_KEY = "berg-professional-token";

interface AuthContextValue {
  token: string | null;
  profile: ProfessionalProfile | null;
  status: "booting" | "anonymous" | "authenticated";
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(() => window.localStorage.getItem(TOKEN_KEY));
  const [profile, setProfile] = useState<ProfessionalProfile | null>(null);
  const [status, setStatus] = useState<"booting" | "anonymous" | "authenticated">(token ? "booting" : "anonymous");

  async function refreshProfile() {
    if (!token) {
      setProfile(null);
      setStatus("anonymous");
      return;
    }

    try {
      const nextProfile = await apiRequest<ProfessionalProfile>("/auth/me", { token });
      setProfile(nextProfile);
      setStatus("authenticated");
    } catch {
      window.localStorage.removeItem(TOKEN_KEY);
      setToken(null);
      setProfile(null);
      setStatus("anonymous");
    }
  }

  async function login(email: string, password: string) {
    const response = await apiRequest<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password })
    });

    window.localStorage.setItem(TOKEN_KEY, response.token);
    setToken(response.token);
  }

  function logout() {
    window.localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setProfile(null);
    setStatus("anonymous");
  }

  useEffect(() => {
    void refreshProfile();
  }, [token]);

  const value = useMemo(
    () => ({
      token,
      profile,
      status,
      login,
      logout,
      refreshProfile
    }),
    [token, profile, status]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}
