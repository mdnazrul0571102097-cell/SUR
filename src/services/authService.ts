import type { AuthSession, LanguageCode, User } from "../types/chat";
import { apiUrl } from "../utils/apiUrl";

const TOKEN_STORAGE_KEY = "sur_auth_token";

function getStoredToken(): string | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage.getItem(TOKEN_STORAGE_KEY) : null;
  } catch {
    return null;
  }
}

function setStoredToken(token: string | null): void {
  try {
    if (typeof localStorage === "undefined") return;
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage restriction
  }
}

/**
 * Modular Authentication Layer (v1.0)
 *
 * Persists authenticated session via HttpOnly Partitioned cookie and restores it
 * automatically across page reloads and app updates without requiring repeated logins.
 */

export interface SignInParams {
  name: string;
  countryCode: string;
  rawPhone: string;
  preferredLanguage: LanguageCode;
}

export interface OtpChallengeHandle {
  verificationId: string;
  e164Phone: string;
}

export interface AuthProvider {
  restoreSession(): Promise<AuthSession | null>;
  signInWithPhone(params: SignInParams): Promise<AuthSession>;
  signOut(token?: string): Promise<void>;
  requestPhoneOtp?(e164Phone: string): Promise<OtpChallengeHandle>;
  verifyPhoneOtp?(handle: OtpChallengeHandle, code: string, name: string): Promise<AuthSession>;
  updateProfile(
    token: string,
    updates: Partial<Pick<User, "name" | "status" | "avatar" | "preferredLanguage">>
  ): Promise<User>;
  updatePhone(
    token: string,
    countryCode: string,
    rawPhone: string
  ): Promise<User>;
}

async function safeParseJson<T>(res: Response, fallbackError: string): Promise<T> {
  const raw = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
  } catch {
    throw new Error(
      res.status >= 500
        ? "Server is temporarily busy. Please try again."
        : fallbackError
    );
  }
  if (!res.ok) {
    const errMsg = typeof parsed.error === "string" ? parsed.error : fallbackError;
    throw new Error(errMsg);
  }
  return parsed as T;
}

class SurAuthService implements AuthProvider {
  async restoreSession(): Promise<AuthSession | null> {
    try {
      const savedToken = getStoredToken();
      const res = await fetch(apiUrl("/api/auth/session"), {
        method: "GET",
        credentials: "include",
        headers: {
          "X-Requested-With": "SUR-App",
          ...(savedToken ? { Authorization: `Bearer ${savedToken}` } : {}),
        },
      });
      if (!res.ok) return null;
      const data = await safeParseJson<{ session?: AuthSession | null }>(
        res,
        "Session restore failed."
      );
      if (data.session?.token) {
        setStoredToken(data.session.token);
      } else {
        setStoredToken(null);
      }
      return data.session || null;
    } catch {
      return null;
    }
  }

  async signInWithPhone(params: SignInParams): Promise<AuthSession> {
    const res = await fetch(apiUrl("/api/auth/signin"), {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "SUR-App",
      },
      body: JSON.stringify(params),
    });

    const session = await safeParseJson<AuthSession>(res, "Sign-in failed.");
    setStoredToken(session.token);
    return session;
  }

  async signOut(token?: string): Promise<void> {
    setStoredToken(null);
    try {
      await fetch(apiUrl("/api/auth/signout"), {
        method: "POST",
        credentials: "include",
        headers: {
          "X-Requested-With": "SUR-App",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
    } catch {
      // Clear client state even if offline
    }
  }

  async updateProfile(
    token: string,
    updates: Partial<Pick<User, "name" | "status" | "avatar" | "preferredLanguage">>
  ): Promise<User> {
    const res = await fetch(apiUrl("/api/me"), {
      method: "PATCH",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "SUR-App",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(updates),
    });

    const data = await safeParseJson<{ user: User }>(
      res,
      "Failed to update profile."
    );
    return data.user;
  }

  async updatePhone(
    token: string,
    countryCode: string,
    rawPhone: string
  ): Promise<User> {
    const res = await fetch(apiUrl("/api/me/phone"), {
      method: "PATCH",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "SUR-App",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ countryCode, rawPhone }),
    });

    const data = await safeParseJson<{ user: User }>(
      res,
      "Failed to update phone number."
    );
    return data.user;
  }

  async updatePreferences(
    token: string,
    updates: Partial<NonNullable<User["preferences"]>>
  ): Promise<User> {
    const res = await fetch(apiUrl("/api/me/preferences"), {
      method: "PATCH",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "SUR-App",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(updates),
    });

    const data = await safeParseJson<{ user: User }>(
      res,
      "Failed to save preferences."
    );
    return data.user;
  }

  async updateSecurityPin(
    token: string,
    twoStepEnabled: boolean,
    pin?: string
  ): Promise<User> {
    const res = await fetch(apiUrl("/api/me/security"), {
      method: "PATCH",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "SUR-App",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ twoStepEnabled, pin }),
    });

    const data = await safeParseJson<{ user: User }>(
      res,
      "Failed to update Two-Step Verification."
    );
    return data.user;
  }

  async getLinkedAccounts(token: string): Promise<User[]> {
    const res = await fetch(apiUrl("/api/auth/accounts"), {
      credentials: "include",
      headers: {
        "X-Requested-With": "SUR-App",
        Authorization: `Bearer ${token}`,
      },
    });
    const data = await safeParseJson<{ accounts: User[] }>(
      res,
      "Failed to load accounts."
    );
    return data.accounts;
  }

  async addLinkedAccount(
    token: string,
    params: SignInParams
  ): Promise<AuthSession & { accounts: User[] }> {
    const res = await fetch(apiUrl("/api/auth/add-account"), {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "SUR-App",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(params),
    });
    const session = await safeParseJson<AuthSession & { accounts: User[] }>(
      res,
      "Failed to add account."
    );
    setStoredToken(session.token);
    return session;
  }

  async switchLinkedAccount(
    token: string,
    targetUserId: string
  ): Promise<{ user: User; token: string }> {
    const res = await fetch(apiUrl("/api/auth/switch"), {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "SUR-App",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ targetUserId }),
    });
    const switched = await safeParseJson<{ user: User; token: string }>(
      res,
      "Failed to switch account."
    );
    setStoredToken(switched.token);
    return switched;
  }
}

export const authService = new SurAuthService();
