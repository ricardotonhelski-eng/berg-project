import { createContext, useContext, useEffect, useRef, useState } from "react";

import { API_BASE_URL } from "../api/config";
import type { ApiErrorPayload, AuthResponse, AuthUser } from "../types/api";
import { clearStoredSession, emptySession, readStoredSession, writeStoredSession, type StoredSession } from "./storage";

type AuthStatus = "booting" | "anonymous" | "authenticated";

interface RequestOptions extends Omit<RequestInit, "body"> {
  auth?: boolean;
  body?: BodyInit | Record<string, unknown> | undefined;
  expectedStatus?: number | number[];
  _retry?: boolean;
}

class ApiError extends Error {
  readonly status: number;
  readonly details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

interface AuthContextValue {
  apiBaseUrl: string;
  status: AuthStatus;
  user: AuthUser | null;
  login(email: string, password: string): Promise<void>;
  logout(): Promise<void>;
  request<T>(path: string, options?: RequestOptions): Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function asExpectedStatus(expectedStatus?: number | number[]): number[] {
  if (!expectedStatus) {
    return [200];
  }

  return Array.isArray(expectedStatus) ? expectedStatus : [expectedStatus];
}

async function parseResponse<T>(response: Response): Promise<T | null> {
  const text = await response.text();

  if (!text) {
    return null;
  }

  return JSON.parse(text) as T;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("booting");
  const [session, setSession] = useState<StoredSession>(() => readStoredSession());
  const sessionRef = useRef<StoredSession>(readStoredSession());
  const refreshPromiseRef = useRef<Promise<void> | null>(null);

  function applySession(next: StoredSession) {
    sessionRef.current = next;
    setSession(next);

    if (next.refreshToken || next.accessToken || next.user) {
      writeStoredSession(next);
    } else {
      clearStoredSession();
    }

    setStatus(next.user ? "authenticated" : "anonymous");
  }

  async function rawRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const headers = new Headers(options.headers);
    const auth = options.auth ?? true;
    const expectedStatus = asExpectedStatus(options.expectedStatus);

    if (options.body && !(options.body instanceof FormData)) {
      headers.set("Content-Type", "application/json");
    }

    if (auth && sessionRef.current.accessToken) {
      headers.set("Authorization", `Bearer ${sessionRef.current.accessToken}`);
    }

    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
      body:
        options.body && !(options.body instanceof FormData) && typeof options.body !== "string"
          ? JSON.stringify(options.body)
          : options.body,
    });

    const payload = await parseResponse<ApiErrorPayload | T>(response);

    if (!expectedStatus.includes(response.status)) {
      const errorPayload = payload as ApiErrorPayload | null;
      const message = errorPayload?.message ?? `Falha na requisição (${response.status})`;
      throw new ApiError(response.status, message, errorPayload?.details);
    }

    return payload as T;
  }

  async function refreshSession(): Promise<void> {
    if (!sessionRef.current.refreshToken) {
      applySession(emptySession);
      return;
    }

    if (!refreshPromiseRef.current) {
      refreshPromiseRef.current = rawRequest<AuthResponse>("/auth/refresh", {
        method: "POST",
        auth: false,
        body: {
          refreshToken: sessionRef.current.refreshToken,
        },
      })
        .then((payload) => {
          applySession({
            accessToken: payload.accessToken,
            refreshToken: payload.refreshToken,
            user: payload.user,
          });
        })
        .catch((error) => {
          applySession(emptySession);
          throw error;
        })
        .finally(() => {
          refreshPromiseRef.current = null;
        });
    }

    await refreshPromiseRef.current;
  }

  async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    try {
      return await rawRequest<T>(path, options);
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.status === 401 &&
        (options.auth ?? true) &&
        sessionRef.current.refreshToken &&
        !options._retry
      ) {
        await refreshSession();

        return rawRequest<T>(path, {
          ...options,
          _retry: true,
        });
      }

      throw error;
    }
  }

  async function login(email: string, password: string): Promise<void> {
    const payload = await rawRequest<AuthResponse>("/auth/login", {
      method: "POST",
      auth: false,
      body: { email, password },
    });

    applySession({
      accessToken: payload.accessToken,
      refreshToken: payload.refreshToken,
      user: payload.user,
    });
  }

  async function logout(): Promise<void> {
    const refreshToken = sessionRef.current.refreshToken;

    if (refreshToken) {
      try {
        await rawRequest("/auth/logout", {
          method: "POST",
          auth: false,
          expectedStatus: [204],
          body: { refreshToken },
        });
      } catch {
        // Best effort logout.
      }
    }

    applySession(emptySession);
  }

  useEffect(() => {
    const restoredSession = readStoredSession();

    if (!restoredSession.refreshToken) {
      applySession(emptySession);
      return;
    }

    sessionRef.current = restoredSession;
    setSession(restoredSession);

    void refreshSession();
  }, []);

  return (
    <AuthContext.Provider
      value={{
        apiBaseUrl: API_BASE_URL,
        status,
        user: session.user,
        login,
        logout,
        request,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}
