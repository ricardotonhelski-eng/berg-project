import type { AuthUser } from "../types/api";

const STORAGE_KEY = "berg-client-session";

export interface StoredSession {
  accessToken: string | null;
  refreshToken: string | null;
  user: AuthUser | null;
}

export const emptySession: StoredSession = {
  accessToken: null,
  refreshToken: null,
  user: null,
};

export function readStoredSession(): StoredSession {
  const raw = window.localStorage.getItem(STORAGE_KEY);

  if (!raw) {
    return emptySession;
  }

  try {
    const parsed = JSON.parse(raw) as Partial<StoredSession>;

    return {
      accessToken: parsed.accessToken ?? null,
      refreshToken: parsed.refreshToken ?? null,
      user: parsed.user ?? null,
    };
  } catch {
    return emptySession;
  }
}

export function writeStoredSession(session: StoredSession): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export function clearStoredSession(): void {
  window.localStorage.removeItem(STORAGE_KEY);
}

