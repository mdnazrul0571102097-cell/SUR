import crypto from "crypto";

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

export interface FcmPushRequest {
  type: "message" | "call";
  targetUserId: string;
  data: Record<string, string>;
}

let cachedServiceAccount: ServiceAccount | null | undefined;
let cachedAccessToken: { token: string; expiresAt: number } | null = null;
let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

function tryParseJsonObject(text: string): Partial<ServiceAccount> | null {
  try {
    let parsed: unknown = JSON.parse(text);
    if (typeof parsed === "string") {
      parsed = JSON.parse(parsed);
    }
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Partial<ServiceAccount>;
    }
    return null;
  } catch {
    return null;
  }
}

function parseServiceAccountJson(rawInput: string): Partial<ServiceAccount> | null {
  let candidate = rawInput.trim();
  if (!candidate) return null;

  if (
    candidate.length >= 2 &&
    ((candidate.startsWith("'") && candidate.endsWith("'")) ||
      (candidate.startsWith('"') && candidate.endsWith('"')))
  ) {
    const unwrapped = candidate.slice(1, -1).trim();
    const fromUnwrapped = tryParseJsonObject(unwrapped);
    if (fromUnwrapped) return fromUnwrapped;
    candidate = unwrapped;
  }

  const direct = tryParseJsonObject(candidate);
  if (direct) return direct;

  const escapedNewlines = candidate.replace(/\r\n/g, "\\n").replace(/\n/g, "\\n");
  const fromEscaped = tryParseJsonObject(escapedNewlines);
  if (fromEscaped) return fromEscaped;

  if (candidate.includes('\\"')) {
    const unescapedQuotes = candidate.replace(/\\"/g, '"').replace(/\\\\n/g, "\\n");
    const fromQuotes = tryParseJsonObject(unescapedQuotes);
    if (fromQuotes) return fromQuotes;
  }

  if (!candidate.startsWith("{") && /^[A-Za-z0-9+/=\r\n_-]+$/.test(candidate)) {
    try {
      const normalized = candidate.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
      const decoded = Buffer.from(normalized, "base64").toString("utf8").trim();
      if (decoded.startsWith("{")) {
        const fromB64 = tryParseJsonObject(decoded);
        if (fromB64) return fromB64;
        const fromB64Esc = tryParseJsonObject(
          decoded.replace(/\r\n/g, "\\n").replace(/\n/g, "\\n")
        );
        if (fromB64Esc) return fromB64Esc;
      }
    } catch {
      // Ignore invalid base64
    }
  }

  return null;
}

function loadServiceAccount(): ServiceAccount | null {
  if (cachedServiceAccount) return cachedServiceAccount;
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "").trim();
  if (!raw) {
    return null;
  }
  const parsed = parseServiceAccountJson(raw);
  const projectId = typeof parsed?.project_id === "string" ? parsed.project_id.trim() : "";
  const clientEmail = typeof parsed?.client_email === "string" ? parsed.client_email.trim() : "";
  const rawKey = typeof parsed?.private_key === "string" ? parsed.private_key : "";
  if (projectId && clientEmail && rawKey) {
    const normalizedKey = rawKey
      .replace(/\\r\\n/g, "\n")
      .replace(/\\n/g, "\n")
      .replace(/\r\n/g, "\n")
      .trim();
    if (normalizedKey.includes("PRIVATE KEY")) {
      cachedServiceAccount = {
        project_id: projectId,
        client_email: clientEmail,
        private_key: normalizedKey,
      };
      return cachedServiceAccount;
    }
  }
  return null;
}

export function isFcmConfigured(): boolean {
  return Boolean(loadServiceAccount());
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=+$/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

async function getGoogleAccessToken(sa: ServiceAccount): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  if (cachedAccessToken && cachedAccessToken.expiresAt > Date.now() + 60_000) {
    return cachedAccessToken.token;
  }

  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: sa.client_email,
      scope:
        "https://www.googleapis.com/auth/firebase.messaging https://www.googleapis.com/auth/datastore",
      aud: "https://oauth2.googleapis.com/token",
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );
  const signingInput = `${header}.${claim}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(signingInput);
  signer.end();
  const signature = base64UrlEncode(signer.sign(sa.private_key));
  const assertion = `${signingInput}.${signature}`;

  const resp = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!resp.ok) {
    throw new Error("Failed to obtain Google OAuth2 access token");
  }
  const json = (await resp.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) {
    throw new Error("Missing access_token in OAuth2 response");
  }
  const ttlMs = Math.max(300, Number(json.expires_in) || 3600) * 1000;
  cachedAccessToken = {
    token: json.access_token,
    expiresAt: Date.now() + ttlMs,
  };
  return json.access_token;
}

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  if (cachedCerts && cachedCerts.expiresAt > Date.now()) {
    return cachedCerts.certs;
  }
  const resp = await fetch(
    "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com",
    { signal: AbortSignal.timeout(8_000) }
  );
  if (!resp.ok) {
    throw new Error("Failed to load Firebase signing certificates");
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cc = resp.headers.get("cache-control") || "";
  const match = cc.match(/max-age=(\d+)/i);
  const maxAgeMs = match ? Math.max(300, Number(match[1])) * 1000 : 3600_000;
  cachedCerts = { certs, expiresAt: Date.now() + maxAgeMs };
  return certs;
}

export async function verifyFirebaseIdToken(
  idToken: string,
  expectedProjectId: string
): Promise<string | null> {
  const parts = idToken.split(".");
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(
      Buffer.from(parts[0], "base64url").toString("utf8")
    ) as { alg?: string; kid?: string };
    if (header.alg !== "RS256" || !header.kid) return null;

    const certs = await getFirebasePublicCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify("RSA-SHA256");
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const sigBuf = Buffer.from(parts[2], "base64url");
    if (!verifier.verify(cert, sigBuf)) return null;

    const payload = JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf8")
    ) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
    };
    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.aud !== expectedProjectId) return null;
    if (payload.iss !== `https://securetoken.google.com/${expectedProjectId}`) return null;
    if (typeof payload.sub !== "string" || !payload.sub || payload.sub.length > 128) return null;
    if (typeof payload.exp !== "number" || payload.exp <= nowSec) return null;
    if (typeof payload.iat !== "number" || payload.iat > nowSec + 300) return null;
    return payload.sub;
  } catch {
    return null;
  }
}

async function isBlockedByTarget(
  sa: ServiceAccount,
  accessToken: string,
  targetUserId: string,
  callerUid: string
): Promise<boolean> {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(sa.project_id)}/databases/(default)/documents/users/${encodeURIComponent(targetUserId)}/blocked/${encodeURIComponent(callerUid)}`;
  try {
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(6_000),
    });
    return resp.status === 200;
  } catch {
    return false;
  }
}

async function fetchTargetFcmToken(
  sa: ServiceAccount,
  accessToken: string,
  targetUserId: string
): Promise<string | null> {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(sa.project_id)}/databases/(default)/documents/users/${encodeURIComponent(targetUserId)}/private/settings`;
  const resp = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(6_000),
  });
  if (!resp.ok) return null;
  const doc = (await resp.json()) as {
    fields?: {
      fcmToken?: { stringValue?: string };
      preferences?: {
        mapValue?: {
          fields?: {
            fcmToken?: { stringValue?: string };
          };
        };
      };
    };
  };
  const nested = doc.fields?.preferences?.mapValue?.fields?.fcmToken?.stringValue;
  const top = doc.fields?.fcmToken?.stringValue;
  const token = typeof nested === "string" && nested.trim() ? nested : top;
  return typeof token === "string" && token.trim().length >= 20 ? token.trim() : null;
}

export async function checkRecipientBlockedServerSide(params: {
  callerUid: string;
  targetUserId: string;
}): Promise<{ ok: boolean; blocked: boolean }> {
  const sa = loadServiceAccount();
  if (!sa) {
    return { ok: false, blocked: false };
  }
  if (params.targetUserId === params.callerUid) {
    return { ok: true, blocked: false };
  }
  const accessToken = await getGoogleAccessToken(sa);
  const blocked = await isBlockedByTarget(
    sa,
    accessToken,
    params.targetUserId,
    params.callerUid
  );
  return { ok: true, blocked };
}

export async function sendHighPriorityFcmPush(params: {
  callerUid: string;
  targetUserId: string;
  type: "message" | "call";
  data: Record<string, string>;
}): Promise<{ ok: boolean; reason?: string; fcmErrorCode?: string }> {
  const sa = loadServiceAccount();
  if (!sa) {
    return { ok: false, reason: "not_configured" };
  }

  const accessToken = await getGoogleAccessToken(sa);

  // Respect recipient's block list on the server before delivering any push
  if (await isBlockedByTarget(sa, accessToken, params.targetUserId, params.callerUid)) {
    return { ok: false, reason: "blocked" };
  }

  const fcmToken = await fetchTargetFcmToken(sa, accessToken, params.targetUserId);
  if (!fcmToken) {
    return { ok: false, reason: "no_token" };
  }

  const safeData: Record<string, string> = {
    type: params.type,
    targetUid: params.targetUserId,
    senderId: params.callerUid,
  };
  for (const [k, v] of Object.entries(params.data)) {
    if (/^[a-zA-Z0-9_]{1,40}$/.test(k) && typeof v === "string") {
      safeData[k] = v.slice(0, k === "callerAvatar" ? 500 : 280);
    }
  }

  const endpoint = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(sa.project_id)}/messages:send`;
  const resp = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message: {
        token: fcmToken,
        data: safeData,
        android: {
          priority: "HIGH",
          ttl: params.type === "call" ? "30s" : "86400s",
          direct_boot_ok: true,
        },
      },
    }),
    signal: AbortSignal.timeout(8_000),
  });

  if (!resp.ok) {
    let fcmErrorCode = "";
    try {
      const errJson = (await resp.json()) as {
        error?: { status?: string; details?: Array<{ errorCode?: string }> };
      };
      fcmErrorCode =
        errJson?.error?.details?.find((d) => typeof d?.errorCode === "string")?.errorCode ||
        errJson?.error?.status ||
        "";
    } catch {
      // Ignore non-JSON error body
    }
    return {
      ok: false,
      reason: `fcm_${resp.status}`,
      ...(fcmErrorCode ? { fcmErrorCode } : {}),
    };
  }
  return { ok: true };
}

export function getConfiguredFcmProjectId(): string | null {
  return loadServiceAccount()?.project_id || null;
}
