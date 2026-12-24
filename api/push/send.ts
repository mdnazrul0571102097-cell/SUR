import crypto from "crypto";
import type { IncomingMessage, ServerResponse } from "http";

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

interface VercelReq extends IncomingMessage {
  body?: unknown;
}

let cachedServiceAccount: ServiceAccount | null | undefined;
let cachedAccessToken: { token: string; expiresAt: number } | null = null;
let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

type ServiceAccountParseError =
  | "missing"
  | "invalid_json"
  | "missing_fields"
  | "invalid_private_key";

interface ServiceAccountLoadResult {
  sa: ServiceAccount | null;
  hasEnvVar: boolean;
  envVarLength: number;
  error?: ServiceAccountParseError;
}

function tryParseJsonObject(text: string): Partial<ServiceAccount> | null {
  try {
    let parsed: unknown = JSON.parse(text);
    // Support double-encoded JSON strings (e.g. pasted inside quotes and escaped)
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

  // Strip wrapping single or double quotes if pasted with shell quotes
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

  // 1) Direct JSON or double-encoded JSON
  const direct = tryParseJsonObject(candidate);
  if (direct) return direct;

  // 2) Multi-line private_key pasted with literal newlines or Windows CRLF
  const escapedNewlines = candidate.replace(/\r\n/g, "\\n").replace(/\n/g, "\\n");
  const fromEscaped = tryParseJsonObject(escapedNewlines);
  if (fromEscaped) return fromEscaped;

  // 3) Escaped quotes (e.g. {\"type\":\"service_account\",...})
  if (candidate.includes('\\"')) {
    const unescapedQuotes = candidate.replace(/\\"/g, '"').replace(/\\\\n/g, "\\n");
    const fromQuotes = tryParseJsonObject(unescapedQuotes);
    if (fromQuotes) return fromQuotes;
  }

  // 4) Base64-encoded service account JSON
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

function inspectServiceAccount(): ServiceAccountLoadResult {
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "").trim();
  if (!raw) {
    return {
      sa: null,
      hasEnvVar: false,
      envVarLength: 0,
      error: "missing",
    };
  }
  if (cachedServiceAccount) {
    return {
      sa: cachedServiceAccount,
      hasEnvVar: true,
      envVarLength: raw.length,
    };
  }
  const parsed = parseServiceAccountJson(raw);
  if (!parsed) {
    return {
      sa: null,
      hasEnvVar: true,
      envVarLength: raw.length,
      error: "invalid_json",
    };
  }
  const projectId = typeof parsed.project_id === "string" ? parsed.project_id.trim() : "";
  const clientEmail = typeof parsed.client_email === "string" ? parsed.client_email.trim() : "";
  const rawKey = typeof parsed.private_key === "string" ? parsed.private_key : "";
  if (!projectId || !clientEmail || !rawKey) {
    return {
      sa: null,
      hasEnvVar: true,
      envVarLength: raw.length,
      error: "missing_fields",
    };
  }
  const normalizedKey = rawKey
    .replace(/\\r\\n/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/\r\n/g, "\n")
    .trim();
  if (!normalizedKey.includes("PRIVATE KEY")) {
    return {
      sa: null,
      hasEnvVar: true,
      envVarLength: raw.length,
      error: "invalid_private_key",
    };
  }
  cachedServiceAccount = {
    project_id: projectId,
    client_email: clientEmail,
    private_key: normalizedKey,
  };
  return {
    sa: cachedServiceAccount,
    hasEnvVar: true,
    envVarLength: raw.length,
  };
}

function loadServiceAccount(): ServiceAccount | null {
  return inspectServiceAccount().sa;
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

async function verifyFirebaseIdToken(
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

async function readJsonBody(req: VercelReq): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === "object" && !Array.isArray(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === "string") {
    try {
      const parsed = JSON.parse(req.body) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
    total += buf.length;
    if (total > 64 * 1024) break;
    chunks.push(buf);
  }
  if (chunks.length === 0) return {};
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload));
}

function applyAllowedCors(req: VercelReq, res: ServerResponse): void {
  const rawOrigin = req.headers.origin;
  const origin = Array.isArray(rawOrigin) ? rawOrigin[0] : rawOrigin;
  if (!origin) return;
  const host = Array.isArray(req.headers.host) ? req.headers.host[0] : req.headers.host;
  const isCapacitorOrLocal =
    origin === "https://localhost" ||
    origin === "http://localhost" ||
    origin === "capacitor://localhost" ||
    origin === "app://localhost" ||
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin) ||
    (process.env.APP_URL && origin === process.env.APP_URL) ||
    (process.env.VERCEL_URL && origin === `https://${process.env.VERCEL_URL}`) ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL &&
      origin === `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`) ||
    (host && origin === `https://${host}`);
  if (isCapacitorOrLocal) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, X-Requested-With"
    );
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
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

interface TokenLookupResult {
  token: string | null;
  detail: string;
}

async function fetchTargetFcmToken(
  sa: ServiceAccount,
  accessToken: string,
  targetUserId: string
): Promise<TokenLookupResult> {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(sa.project_id)}/databases/(default)/documents/users/${encodeURIComponent(targetUserId)}/private/settings`;
  try {
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(6_000),
    });
    if (!resp.ok) {
      return { token: null, detail: `http_${resp.status}` };
    }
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
    const prefsFields = doc.fields?.preferences?.mapValue?.fields;
    const rawNested = prefsFields?.fcmToken?.stringValue;
    const rawTop = doc.fields?.fcmToken?.stringValue;
    const chosen = typeof rawNested === "string" && rawNested.trim()
      ? rawNested
      : typeof rawTop === "string" && rawTop.trim()
        ? rawTop
        : null;
    if (chosen === null) {
      if (!doc.fields?.preferences?.mapValue?.fields) {
        return { token: null, detail: "missing_prefs" };
      }
      if (!("fcmToken" in (prefsFields || {}))) {
        return { token: null, detail: "missing_field" };
      }
      return { token: null, detail: "empty_token" };
    }
    const trimmed = chosen.trim();
    if (trimmed.length < 20) {
      return { token: null, detail: `short_token_${trimmed.length}` };
    }
    return { token: trimmed, detail: "ok" };
  } catch (err) {
    return {
      token: null,
      detail: `exception_${err instanceof Error ? err.name : "unknown"}`,
    };
  }
}

async function saveUserFcmTokenAdmin(
  sa: ServiceAccount,
  accessToken: string,
  userId: string,
  fcmToken: string
): Promise<{ ok: boolean; status: number; code?: string }> {
  const nowMs = Date.now();
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(sa.project_id)}/databases/(default)/documents/users/${encodeURIComponent(userId)}/private/settings`;
  const url = `${baseUrl}?updateMask.fieldPaths=preferences.fcmToken&updateMask.fieldPaths=preferences.fcmTokenUpdatedAt&updateMask.fieldPaths=updatedAt`;
  const resp = await fetch(url, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      fields: {
        updatedAt: { integerValue: String(nowMs) },
        preferences: {
          mapValue: {
            fields: {
              fcmToken: { stringValue: fcmToken },
              fcmTokenUpdatedAt: { integerValue: String(nowMs) },
            },
          },
        },
      },
    }),
    signal: AbortSignal.timeout(8_000),
  });
  if (resp.ok) {
    return { ok: true, status: resp.status };
  }
  let code = "";
  try {
    const errJson = (await resp.json()) as { error?: { status?: string } };
    code = errJson?.error?.status || "";
  } catch {
    // Ignore non-JSON error body
  }
  return { ok: false, status: resp.status, ...(code ? { code } : {}) };
}

export default async function handler(
  req: VercelReq,
  res: ServerResponse
): Promise<void> {
  applyAllowedCors(req, res);
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method === "GET") {
    const check = inspectServiceAccount();
    sendJson(res, check.sa ? 200 : 503, {
      ok: Boolean(check.sa),
      configured: Boolean(check.sa),
      hasEnvVar: check.hasEnvVar,
      envVarLength: check.envVarLength,
      ...(check.sa ? { projectId: check.sa.project_id } : { parseError: check.error }),
    });
    return;
  }
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "Method not allowed." });
    return;
  }

  const saCheck = inspectServiceAccount();
  const sa = saCheck.sa;
  if (!sa) {
    console.error(
      `[SUR Push] not_configured: hasEnvVar=${saCheck.hasEnvVar} len=${saCheck.envVarLength} error=${saCheck.error || "unknown"}`
    );
    sendJson(res, 503, {
      ok: false,
      configured: false,
      reason: saCheck.error || "not_configured",
    });
    return;
  }

  const rawAuth = req.headers.authorization;
  const authHeader = String(Array.isArray(rawAuth) ? rawAuth[0] : rawAuth || "");
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!bearerMatch || !bearerMatch[1]) {
    sendJson(res, 401, { error: "Authentication required." });
    return;
  }

  const callerUid = await verifyFirebaseIdToken(bearerMatch[1].trim(), sa.project_id);
  if (!callerUid) {
    console.warn(`[SUR Push] auth_failed for project=${sa.project_id}`);
    sendJson(res, 401, { error: "Invalid authentication token." });
    return;
  }

  const body = await readJsonBody(req);
  const mode =
    body.mode === "check_block"
      ? "check_block"
      : body.mode === "register_token"
        ? "register_token"
        : body.mode === "client_token_status"
          ? "client_token_status"
          : "push";

  if (mode === "client_token_status") {
    const rawCode = typeof body.errorCode === "string" ? body.errorCode : "empty";
    const safeCode = rawCode.replace(/[^a-zA-Z0-9_.:-]/g, "_").slice(0, 80);
    console.warn(`[SUR Push] client_token_error=${safeCode}`);
    sendJson(res, 200, { ok: true });
    return;
  }

  if (mode === "register_token") {
    const fcmToken =
      typeof body.fcmToken === "string" ? body.fcmToken.trim() : "";
    if (fcmToken.length < 20 || fcmToken.length > 512) {
      sendJson(res, 400, { ok: false, error: "Invalid fcmToken." });
      return;
    }
    try {
      const accessToken = await getGoogleAccessToken(sa);
      const saved = await saveUserFcmTokenAdmin(sa, accessToken, callerUid, fcmToken);
      if (!saved.ok) {
        console.error(
          `[SUR Push] token_register_failed status=${saved.status} code=${saved.code || "unknown"}`
        );
        sendJson(res, 502, {
          ok: false,
          reason: `firestore_${saved.status}`,
          ...(saved.code ? { code: saved.code } : {}),
        });
        return;
      }
      console.log(`[SUR Push] token_registered len=${fcmToken.length}`);
      sendJson(res, 200, { ok: true });
      return;
    } catch (err) {
      console.error(
        `[SUR Push] token_register_exception: ${err instanceof Error ? err.message : "unknown"}`
      );
      sendJson(res, 502, { ok: false, error: "Token registration failed." });
      return;
    }
  }

  const targetUserId =
    typeof body.targetUserId === "string" ? body.targetUserId.trim() : "";
  if (!/^[a-zA-Z0-9_-]{4,128}$/.test(targetUserId)) {
    sendJson(res, 400, { error: "Invalid targetUserId." });
    return;
  }

  if (mode === "check_block") {
    if (targetUserId === callerUid) {
      sendJson(res, 200, { ok: true, blocked: false });
      return;
    }
    try {
      const accessToken = await getGoogleAccessToken(sa);
      const blocked = await isBlockedByTarget(sa, accessToken, targetUserId, callerUid);
      sendJson(res, 200, { ok: true, blocked });
      return;
    } catch (err) {
      console.error(
        `[SUR Push] check_block_failed: ${err instanceof Error ? err.message : "unknown"}`
      );
      sendJson(res, 502, { ok: false, error: "Block verification failed." });
      return;
    }
  }

  const pushType =
    body.type === "call" || body.type === "message" || body.type === "call_cancel"
      ? body.type
      : null;
  if (!pushType) {
    sendJson(res, 400, { error: "Invalid push payload." });
    return;
  }
  if (targetUserId === callerUid) {
    sendJson(res, 200, { ok: false, reason: "self" });
    return;
  }

  const rawData =
    body.data && typeof body.data === "object" && !Array.isArray(body.data)
      ? (body.data as Record<string, unknown>)
      : {};
  const safeData: Record<string, string> = {
    type: pushType,
    targetUid: targetUserId,
    senderId: callerUid,
  };
  for (const [k, v] of Object.entries(rawData)) {
    if (typeof v === "string" && /^[a-zA-Z0-9_]{1,40}$/.test(k)) {
      safeData[k] = v.slice(0, k === "callerAvatar" ? 500 : 280);
    }
  }

  const isCallSignal = pushType === "call" || pushType === "call_cancel";

  try {
    const accessToken = await getGoogleAccessToken(sa);
    const [blocked, tokenResult] = await Promise.all([
      isBlockedByTarget(sa, accessToken, targetUserId, callerUid),
      fetchTargetFcmToken(sa, accessToken, targetUserId),
    ]);
    if (blocked) {
      console.log(`[SUR Push] blocked type=${pushType}`);
      sendJson(res, 200, { ok: false, reason: "blocked" });
      return;
    }
    if (!tokenResult.token) {
      console.warn(`[SUR Push] no_token type=${pushType} detail=${tokenResult.detail}`);
      sendJson(res, 200, { ok: false, reason: "no_token", detail: tokenResult.detail });
      return;
    }
    const fcmToken = tokenResult.token;
    const serverPushAt = String(Date.now());
    safeData.serverPushAt = serverPushAt;

    const androidPayload: Record<string, unknown> = {
      priority: "HIGH",
      ttl: isCallSignal ? "30s" : "86400s",
      direct_boot_ok: true,
    };
    if (isCallSignal) {
      androidPayload.collapse_key = `sur_call_${callerUid}`;
    }

    const endpoint = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(sa.project_id)}/messages:send`;
    const fcmResp = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: {
          token: fcmToken,
          data: safeData,
          android: androidPayload,
        },
      }),
      signal: AbortSignal.timeout(8_000),
    });

    if (!fcmResp.ok) {
      let fcmErrorCode = "";
      try {
        const errJson = (await fcmResp.json()) as {
          error?: { status?: string; details?: Array<{ errorCode?: string }> };
        };
        fcmErrorCode =
          errJson?.error?.details?.find((d) => typeof d?.errorCode === "string")
            ?.errorCode ||
          errJson?.error?.status ||
          "";
      } catch {
        // Ignore non-JSON error body
      }
      console.error(
        `[SUR Push] fcm_error type=${pushType} status=${fcmResp.status} code=${fcmErrorCode || "unknown"}`
      );
      sendJson(res, 200, {
        ok: false,
        reason: `fcm_${fcmResp.status}`,
        ...(fcmErrorCode ? { fcmErrorCode } : {}),
      });
      return;
    }
    console.log(`[SUR Push] sent_ok type=${pushType}`);
    sendJson(res, 200, { ok: true, serverPushAt });
  } catch (err) {
    console.error(
      `[SUR Push] delivery_exception type=${pushType}: ${err instanceof Error ? err.message : "unknown"}`
    );
    sendJson(res, 502, { ok: false, error: "Push delivery failed." });
  }
}
