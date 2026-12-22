import "dotenv/config";
import express, { type Request, type Response, type NextFunction } from "express";
import http from "http";
import path from "path";
import crypto from "crypto";
import { WebSocketServer, WebSocket } from "ws";
import { createServer as createViteServer } from "vite";
import {
  store,
  type LanguageCode,
  type MessageRecord,
  type MessageType,
  type StatusBgStyle,
  type StatusPrivacy,
  type StatusType,
} from "./server/store.ts";
import {
  translateTextWithGemini,
  translateVoiceWithGemini,
  synthesizeSpeechWithGemini,
  askSurAiWithGemini,
} from "./server/geminiTranslate.ts";
import {
  formatCountryPhoneError,
  validatePhoneForCountry,
} from "./src/utils/phone.ts";
import {
  checkRecipientBlockedServerSide,
  getConfiguredFcmProjectId,
  sendHighPriorityFcmPush,
  verifyFirebaseIdToken as verifyFirebaseTokenForPush,
} from "./server/fcmPush.ts";

const PORT = Number(process.env.PORT) || 3000;
const SESSION_COOKIE_NAME = "sur_session";
const DEVICE_COOKIE_NAME = "sur_device";
const COOKIE_MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30 days

interface AuthedRequest extends Request {
  userId?: string;
  sessionToken?: string;
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function setSessionCookie(res: Response, token: string): void {
  res.append(
    "Set-Cookie",
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=None; Partitioned; Path=/; Max-Age=${COOKIE_MAX_AGE_SEC}`
  );
}

function setDeviceCookie(res: Response, deviceId: string): void {
  res.append(
    "Set-Cookie",
    `${DEVICE_COOKIE_NAME}=${encodeURIComponent(deviceId)}; HttpOnly; Secure; SameSite=None; Partitioned; Path=/; Max-Age=${COOKIE_MAX_AGE_SEC}`
  );
}

function clearSessionCookie(res: Response): void {
  res.append(
    "Set-Cookie",
    `${SESSION_COOKIE_NAME}=; HttpOnly; Secure; SameSite=None; Partitioned; Path=/; Max-Age=0`
  );
}

function isSafeCookieMutation(req: Request): boolean {
  if (req.headers["x-requested-with"] === "SUR-App") {
    return true;
  }
  const origin = req.headers.origin;
  const host = (req.headers["x-forwarded-host"] as string) || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      return originHost === host;
    } catch {
      return false;
    }
  }
  return false;
}

const firebaseTokenUidCache = new Map<string, { uid: string; expiresAt: number }>();

async function verifyFirebaseIdToken(idToken: string): Promise<string | null> {
  const cached = firebaseTokenUidCache.get(idToken);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.uid;
  }
  const apiKey = process.env.FIREBASE_WEB_API_KEY || "AIzaSyCvi1W9zAUeLtV0_C1kaTbfAGc1_DjhagM";
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { users?: Array<{ localId?: string }> };
    const uid = data.users?.[0]?.localId;
    if (!uid) return null;
    firebaseTokenUidCache.set(idToken, { uid, expiresAt: Date.now() + 5 * 60 * 1000 });
    return uid;
  } catch {
    return null;
  }
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : undefined;

  if (bearerToken) {
    const userId = store.getUserIdBySessionToken(bearerToken);
    if (userId) {
      req.userId = userId;
      req.sessionToken = bearerToken;
      next();
      return;
    }
    const firebaseUid = await verifyFirebaseIdToken(bearerToken);
    if (firebaseUid) {
      req.userId = firebaseUid;
      req.sessionToken = bearerToken;
      next();
      return;
    }
  }

  const cookies = parseCookies(req);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    const isMutation = !["GET", "HEAD", "OPTIONS"].includes(req.method.toUpperCase());
    if (isMutation && !isSafeCookieMutation(req)) {
      res.status(403).json({ error: "Forbidden request origin." });
      return;
    }
    const userId = store.getUserIdBySessionToken(cookieToken);
    if (userId) {
      req.userId = userId;
      req.sessionToken = cookieToken;
      next();
      return;
    }
  }

  res.status(401).json({ error: "Authentication required." });
}

function isValidLanguage(lang: unknown): lang is LanguageCode {
  return (
    lang === "en" ||
    lang === "bn" ||
    lang === "ar" ||
    lang === "ur" ||
    lang === "hi" ||
    lang === "es"
  );
}

async function startServer() {
  const app = express();
  app.set("trust proxy", 1);
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    const isCapacitorOrLocal =
      origin === "https://localhost" ||
      origin === "http://localhost" ||
      origin === "capacitor://localhost" ||
      (origin && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) ||
      (process.env.APP_URL && origin === process.env.APP_URL);
    if (origin && isCapacitorOrLocal) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader(
        "Access-Control-Allow-Headers",
        "Content-Type, Authorization, X-Requested-With"
      );
      res.setHeader(
        "Access-Control-Allow-Methods",
        "GET, POST, PATCH, DELETE, OPTIONS"
      );
      if (req.method === "OPTIONS") {
        res.status(204).end();
        return;
      }
    }
    next();
  });
  app.use(express.json({ limit: "16mb" }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: "/ws" });
  const activeSockets = new Map<string, Set<WebSocket>>();

  function isUserOnline(userId: string): boolean {
    const set = activeSockets.get(userId);
    return Boolean(set && set.size > 0);
  }

  function sendToUser(userId: string, event: string, payload: unknown): void {
    const sockets = activeSockets.get(userId);
    if (!sockets) return;
    const data = JSON.stringify({ event, payload });
    for (const ws of sockets) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(data);
      }
    }
  }

  function broadcastPresence(userId: string, online: boolean): void {
    const contacts = store.getContactsForUser(userId);
    for (const c of contacts) {
      if (c.isGroup) continue;
      sendToUser(c.user.id, "presence:update", {
        userId,
        online,
        lastSeenAt: Date.now(),
      });
    }
  }

  wss.on("connection", (ws, req) => {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const token =
      url.searchParams.get("token") || parseCookies(req as Request)[SESSION_COOKIE_NAME];
    const userId = store.getUserIdBySessionToken(token);
    if (!userId) {
      ws.close(4001, "Unauthorized");
      return;
    }

    if (!activeSockets.has(userId)) {
      activeSockets.set(userId, new Set());
    }
    activeSockets.get(userId)!.add(ws);

    const deliveredUpdates = store.markMessagesDeliveredForUser(userId);
    for (const upd of deliveredUpdates) {
      sendToUser(upd.senderId, "message:status", {
        messageIds: upd.messageIds,
        status: "delivered",
        peerId: userId,
      });
    }

    broadcastPresence(userId, true);

    ws.on("close", () => {
      const set = activeSockets.get(userId);
      if (set) {
        set.delete(ws);
        if (set.size === 0) {
          activeSockets.delete(userId);
          store.updateUser(userId, {});
          broadcastPresence(userId, false);
        }
      }
    });
  });

  // --- Auth Routes ---
  app.get("/api/auth/session", (req: Request, res: Response) => {
    const cookies = parseCookies(req);
    const authHeader = req.headers.authorization;
    const bearerToken =
      authHeader && authHeader.startsWith("Bearer ")
        ? authHeader.slice(7).trim()
        : undefined;
    const activeToken = bearerToken || cookies[SESSION_COOKIE_NAME];
    const userId = store.getUserIdBySessionToken(activeToken);
    if (!userId || !activeToken) {
      res.json({ session: null });
      return;
    }
    const user = store.getUserById(userId);
    if (!user) {
      clearSessionCookie(res);
      res.json({ session: null });
      return;
    }
    const deviceId = cookies[DEVICE_COOKIE_NAME] || crypto.randomBytes(24).toString("hex");
    store.linkAccountToDevice(deviceId, user.id);
    setSessionCookie(res, activeToken);
    setDeviceCookie(res, deviceId);
    res.json({ session: { user: store.toPublicUser(user), token: activeToken, isNew: false } });
  });

  app.post("/api/auth/signin", (req: Request, res: Response) => {
    const { name, countryCode, countryIso, rawPhone, preferredLanguage } = req.body ?? {};
    if (typeof name !== "string" || name.trim().length < 1 || name.trim().length > 60) {
      res.status(400).json({ error: "Please enter a valid display name." });
      return;
    }
    if (typeof countryCode !== "string" || !/^\+\d{1,4}$/.test(countryCode.trim())) {
      res.status(400).json({ error: "Please select a valid country code." });
      return;
    }
    if (typeof rawPhone !== "string" || !rawPhone.trim()) {
      res.status(400).json({ error: "Please enter a valid phone number." });
      return;
    }

    const lang: LanguageCode = isValidLanguage(preferredLanguage) ? preferredLanguage : "en";
    const phoneCheck = validatePhoneForCountry(
      countryCode.trim(),
      rawPhone,
      typeof countryIso === "string" ? countryIso : undefined
    );
    if (!phoneCheck.valid) {
      res.status(400).json({ error: formatCountryPhoneError(phoneCheck, lang) });
      return;
    }
    const e164Phone = phoneCheck.e164;

    const { user, isNew } = store.signInOrRegister({
      name: name.trim(),
      countryCode: countryCode.trim(),
      phone: e164Phone,
      preferredLanguage: lang,
    });

    const cookies = parseCookies(req);
    const deviceId = cookies[DEVICE_COOKIE_NAME] || crypto.randomBytes(24).toString("hex");
    store.linkAccountToDevice(deviceId, user.id);

    const token = store.createSession(user.id);
    setSessionCookie(res, token);
    setDeviceCookie(res, deviceId);
    res.json({ user: store.toPublicUser(user), token, isNew });
  });

  app.get("/api/auth/accounts", requireAuth, (req: AuthedRequest, res: Response) => {
    const cookies = parseCookies(req);
    const deviceId = cookies[DEVICE_COOKIE_NAME];
    const accounts = store.getLinkedUsersForDevice(deviceId, req.userId!);
    res.json({ accounts });
  });

  app.post("/api/auth/add-account", requireAuth, (req: AuthedRequest, res: Response) => {
    const { name, countryCode, countryIso, rawPhone, preferredLanguage } = req.body ?? {};
    if (typeof name !== "string" || name.trim().length < 1 || name.trim().length > 60) {
      res.status(400).json({ error: "Please enter a valid display name." });
      return;
    }
    if (typeof countryCode !== "string" || !/^\+\d{1,4}$/.test(countryCode.trim())) {
      res.status(400).json({ error: "Please select a valid country code." });
      return;
    }
    if (typeof rawPhone !== "string" || !rawPhone.trim()) {
      res.status(400).json({ error: "Please enter a valid phone number." });
      return;
    }

    const lang: LanguageCode = isValidLanguage(preferredLanguage) ? preferredLanguage : "en";
    const phoneCheck = validatePhoneForCountry(
      countryCode.trim(),
      rawPhone,
      typeof countryIso === "string" ? countryIso : undefined
    );
    if (!phoneCheck.valid) {
      res.status(400).json({ error: formatCountryPhoneError(phoneCheck, lang) });
      return;
    }
    const e164Phone = phoneCheck.e164;

    const { user, isNew } = store.signInOrRegister({
      name: name.trim(),
      countryCode: countryCode.trim(),
      phone: e164Phone,
      preferredLanguage: lang,
    });

    const cookies = parseCookies(req);
    const deviceId = cookies[DEVICE_COOKIE_NAME] || crypto.randomBytes(24).toString("hex");
    store.linkAccountToDevice(deviceId, req.userId!);
    store.linkAccountToDevice(deviceId, user.id);

    const token = store.createSession(user.id);
    setSessionCookie(res, token);
    setDeviceCookie(res, deviceId);
    res.json({
      user: store.toPublicUser(user),
      token,
      isNew,
      accounts: store.getLinkedUsersForDevice(deviceId, user.id),
    });
  });

  app.post("/api/auth/switch", requireAuth, (req: AuthedRequest, res: Response) => {
    const { targetUserId } = req.body ?? {};
    if (typeof targetUserId !== "string" || !targetUserId.trim()) {
      res.status(400).json({ error: "targetUserId is required." });
      return;
    }
    const targetId = targetUserId.trim();
    const cookies = parseCookies(req);
    const deviceId = cookies[DEVICE_COOKIE_NAME];
    if (targetId !== req.userId && !store.isUserLinkedToDevice(deviceId, targetId)) {
      res.status(403).json({ error: "Account is not linked to this device." });
      return;
    }
    const targetUser = store.getUserById(targetId);
    if (!targetUser) {
      res.status(404).json({ error: "Account not found." });
      return;
    }
    const token = store.createSession(targetUser.id);
    setSessionCookie(res, token);
    res.json({ user: store.toPublicUser(targetUser), token });
  });

  app.post("/api/auth/signout", (req: Request, res: Response) => {
    if (!isSafeCookieMutation(req)) {
      res.status(403).json({ error: "Forbidden request origin." });
      return;
    }
    const authHeader = req.headers.authorization;
    const bearerToken =
      authHeader && authHeader.startsWith("Bearer ")
        ? authHeader.slice(7).trim()
        : undefined;
    const cookieToken = parseCookies(req)[SESSION_COOKIE_NAME];
    if (bearerToken) store.deleteSession(bearerToken);
    if (cookieToken) store.deleteSession(cookieToken);
    clearSessionCookie(res);
    res.json({ success: true });
  });

  // --- Profile Routes ---
  app.get("/api/me", requireAuth, (req: AuthedRequest, res: Response) => {
    const user = store.getUserById(req.userId!);
    if (!user) {
      res.status(404).json({ error: "User not found." });
      return;
    }
    res.json({ user: store.toPublicUser(user) });
  });

  app.patch("/api/me", requireAuth, (req: AuthedRequest, res: Response) => {
    const { name, status, avatar, preferredLanguage } = req.body ?? {};
    if (avatar !== undefined) {
      if (typeof avatar !== "string") {
        res.status(400).json({ error: "Invalid avatar format." });
        return;
      }
      const isAllowedAvatar =
        avatar === "" ||
        avatar.startsWith("/src/assets/images/") ||
        /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(avatar);
      if (!isAllowedAvatar || avatar.length > 2_000_000) {
        res.status(400).json({ error: "Avatar must be a PNG, JPEG, or WebP image under 1.5MB." });
        return;
      }
    }

    const updated = store.updateUser(req.userId!, {
      name: typeof name === "string" ? name : undefined,
      status: typeof status === "string" ? status : undefined,
      avatar: typeof avatar === "string" ? avatar : undefined,
      preferredLanguage: isValidLanguage(preferredLanguage) ? preferredLanguage : undefined,
    });

    if (!updated) {
      res.status(404).json({ error: "User not found." });
      return;
    }
    res.json({ user: store.toPublicUser(updated) });
  });

  app.patch("/api/me/phone", requireAuth, (req: AuthedRequest, res: Response) => {
    const { countryCode, countryIso, rawPhone } = req.body ?? {};
    if (typeof countryCode !== "string" || !/^\+\d{1,4}$/.test(countryCode.trim())) {
      res.status(400).json({ error: "Please select a valid country code." });
      return;
    }
    if (typeof rawPhone !== "string" || !rawPhone.trim()) {
      res.status(400).json({ error: "Please enter a valid phone number." });
      return;
    }
    const phoneCheck = validatePhoneForCountry(
      countryCode.trim(),
      rawPhone,
      typeof countryIso === "string" ? countryIso : undefined
    );
    if (!phoneCheck.valid) {
      res.status(400).json({ error: formatCountryPhoneError(phoneCheck, "en") });
      return;
    }
    const e164Phone = phoneCheck.e164;
    const result = store.updateUserPhone(req.userId!, countryCode.trim(), e164Phone);
    if (result.error || !result.user) {
      res.status(409).json({ error: result.error || "Could not update phone number." });
      return;
    }
    res.json({ user: store.toPublicUser(result.user) });
  });

  app.patch("/api/me/preferences", requireAuth, (req: AuthedRequest, res: Response) => {
    const updated = store.updatePreferences(req.userId!, req.body ?? {});
    if (!updated) {
      res.status(404).json({ error: "User not found." });
      return;
    }
    res.json({ user: updated });
  });

  app.patch("/api/me/security", requireAuth, (req: AuthedRequest, res: Response) => {
    const { twoStepEnabled, pin } = req.body ?? {};
    if (typeof twoStepEnabled !== "boolean") {
      res.status(400).json({ error: "twoStepEnabled must be boolean." });
      return;
    }
    const result = store.setTwoStepVerification(
      req.userId!,
      twoStepEnabled,
      typeof pin === "string" ? pin : undefined
    );
    if (result.error || !result.user) {
      res.status(400).json({ error: result.error || "Failed to update security settings." });
      return;
    }
    res.json({ user: result.user });
  });

  // --- Contacts, Blocked Users, Files, Groups & Status Routes ---
  app.get("/api/contacts", requireAuth, (req: AuthedRequest, res: Response) => {
    const contacts = store.getContactsForUser(req.userId!).map((item) => ({
      user: item.isGroup
        ? { ...item.user, online: false }
        : store.applyPrivacyView(req.userId!, item.user, isUserOnline(item.user.id)),
      isGroup: Boolean(item.isGroup),
      memberCount: item.memberCount,
      lastMessage: item.lastMessage
        ? {
            id: item.lastMessage.id,
            senderId: item.lastMessage.senderId,
            receiverId: item.lastMessage.receiverId,
            senderName: item.lastMessage.senderName,
            isGroup: item.lastMessage.isGroup,
            type: item.lastMessage.type,
            text: item.lastMessage.text,
            durationSec: item.lastMessage.durationSec,
            status: item.lastMessage.status,
            createdAt: item.lastMessage.createdAt,
          }
        : null,
      unreadCount: item.unreadCount,
    }));
    res.json({ contacts });
  });

  app.get("/api/contacts/blocked", requireAuth, (req: AuthedRequest, res: Response) => {
    const users = store.getBlockedUsers(req.userId!);
    res.json({ users });
  });

  app.post("/api/contacts/block", requireAuth, (req: AuthedRequest, res: Response) => {
    const { targetUserId } = req.body ?? {};
    if (typeof targetUserId !== "string" || !targetUserId.trim()) {
      res.status(400).json({ error: "targetUserId is required." });
      return;
    }
    const ok = store.blockUser(req.userId!, targetUserId.trim());
    if (!ok) {
      res.status(404).json({ error: "User not found." });
      return;
    }
    res.json({ users: store.getBlockedUsers(req.userId!) });
  });

  app.post("/api/contacts/unblock", requireAuth, (req: AuthedRequest, res: Response) => {
    const { targetUserId } = req.body ?? {};
    if (typeof targetUserId !== "string" || !targetUserId.trim()) {
      res.status(400).json({ error: "targetUserId is required." });
      return;
    }
    store.unblockUser(req.userId!, targetUserId.trim());
    res.json({ users: store.getBlockedUsers(req.userId!) });
  });

  app.get("/api/files", requireAuth, (req: AuthedRequest, res: Response) => {
    const data = store.getUserFiles(req.userId!);
    res.json(data);
  });

  app.delete("/api/files/:messageId", requireAuth, (req: AuthedRequest, res: Response) => {
    const messageId = req.params.messageId;
    if (!messageId) {
      res.status(400).json({ error: "File ID is required." });
      return;
    }
    const deleted = store.deleteUserFileMessage(req.userId!, messageId);
    if (!deleted) {
      res.status(404).json({ error: "File not found or not permitted." });
      return;
    }
    res.json({ success: true, ...store.getUserFiles(req.userId!) });
  });

  app.get("/api/users/directory", requireAuth, (req: AuthedRequest, res: Response) => {
    const users = store.getAllOtherUsers(req.userId!).map((u) =>
      store.applyPrivacyView(req.userId!, u, isUserOnline(u.id))
    );
    res.json({ users });
  });

  app.get("/api/users/search", requireAuth, (req: AuthedRequest, res: Response) => {
    const phone = String(req.query.phone || "").trim();
    const isSurIdQuery = /^(usr_|user_)[a-zA-Z0-9_-]{3,}$/i.test(phone);
    if (!phone || (!isSurIdQuery && phone.replace(/\D/g, "").length < 3)) {
      res.json({ users: [] });
      return;
    }
    const users = store.searchUsersByPhone(phone, req.userId!).map((u) =>
      store.applyPrivacyView(req.userId!, u, isUserOnline(u.id))
    );
    res.json({ users });
  });

  app.post("/api/contacts/add", requireAuth, (req: AuthedRequest, res: Response) => {
    const { contactUserId } = req.body ?? {};
    if (typeof contactUserId !== "string" || !contactUserId.trim()) {
      res.status(400).json({ error: "contactUserId is required." });
      return;
    }
    const ok = store.addContact(req.userId!, contactUserId.trim());
    if (!ok) {
      res.status(404).json({ error: "Contact user not found." });
      return;
    }
    const peer = store.getUserById(contactUserId.trim());
    res.json({
      success: true,
      contact: peer
        ? store.applyPrivacyView(req.userId!, peer, isUserOnline(peer.id))
        : null,
    });
  });

  app.post("/api/groups", requireAuth, (req: AuthedRequest, res: Response) => {
    const { name, memberIds } = req.body ?? {};
    if (typeof name !== "string" || !name.trim() || name.trim().length > 60) {
      res.status(400).json({ error: "Group name must be between 1 and 60 characters." });
      return;
    }
    const members = Array.isArray(memberIds)
      ? memberIds.filter((id): id is string => typeof id === "string")
      : [];
    const group = store.createGroup(req.userId!, name.trim(), members);
    res.status(201).json({ group });
  });

  app.post("/api/groups/:groupId/members", requireAuth, (req: AuthedRequest, res: Response) => {
    const groupId = req.params.groupId;
    const { memberIds } = req.body ?? {};
    if (!Array.isArray(memberIds) || memberIds.length === 0) {
      res.status(400).json({ error: "Please select at least one contact to add." });
      return;
    }
    const cleanIds = memberIds.filter((id): id is string => typeof id === "string");
    const result = store.addGroupMembers(req.userId!, groupId, cleanIds);
    if (result.error || !result.group) {
      res.status(404).json({ error: result.error || "Group not found." });
      return;
    }
    if (result.noticeMessage) {
      for (const memberId of result.group.memberIds) {
        sendToUser(memberId, "message:new", result.noticeMessage);
      }
    }
    res.json({ group: result.group, message: result.noticeMessage || null });
  });

  app.get("/api/statuses", requireAuth, (req: AuthedRequest, res: Response) => {
    const statuses = store.getStatusesForUser(req.userId!);
    res.json({ statuses });
  });

  app.post("/api/statuses", requireAuth, (req: AuthedRequest, res: Response) => {
    const {
      type = "text",
      text = "",
      mood,
      bgStyle,
      mediaBase64,
      mediaMimeType,
      audioBase64,
      audioMimeType,
      durationSec,
      sizeBytes,
      privacy = "friends",
      allowShare = true,
    } = req.body ?? {};

    const allowedStatusTypes: StatusType[] = ["text", "image", "video", "voice"];
    if (!allowedStatusTypes.includes(type)) {
      res.status(400).json({ error: "Invalid status type." });
      return;
    }
    const statusType = type as StatusType;
    const statusPrivacy: StatusPrivacy = privacy === "public" ? "public" : "friends";
    const allowedBg: StatusBgStyle[] = ["ocean", "sunset", "emerald", "midnight", "violet"];
    const cleanBg: StatusBgStyle | undefined = allowedBg.includes(bgStyle) ? bgStyle : undefined;
    const cleanText = typeof text === "string" ? text.trim() : "";
    const cleanMood = typeof mood === "string" ? mood.trim().slice(0, 40) : undefined;

    if (cleanText.length > 300) {
      res.status(400).json({ error: "Status caption must be 300 characters or fewer." });
      return;
    }

    if (statusType === "text" && !cleanText) {
      res.status(400).json({ error: "Status text must be between 1 and 300 characters." });
      return;
    }

    let safeMediaBase64: string | undefined;
    let safeMediaMime: string | undefined;
    let safeAudioBase64: string | undefined;
    let safeAudioMime: string | undefined;
    let safeDuration: number | undefined;

    if (statusType === "image") {
      if (
        typeof mediaBase64 !== "string" ||
        mediaBase64.length < 16 ||
        mediaBase64.length > 1_100_000 ||
        typeof mediaMimeType !== "string" ||
        !mediaMimeType.startsWith("image/")
      ) {
        res.status(400).json({ error: "Compressed status photo under 800 KB is required." });
        return;
      }
      safeMediaBase64 = mediaBase64;
      safeMediaMime = mediaMimeType.slice(0, 80);
    } else if (statusType === "video") {
      if (
        typeof mediaBase64 !== "string" ||
        mediaBase64.length < 16 ||
        mediaBase64.length > 12_500_000 ||
        typeof mediaMimeType !== "string" ||
        !mediaMimeType.startsWith("video/")
      ) {
        res.status(400).json({ error: "Compressed 720p status video is required." });
        return;
      }
      if (typeof durationSec !== "number" || !Number.isFinite(durationSec) || durationSec <= 0 || durationSec > 30) {
        res.status(400).json({ error: "Status video duration must be between 1 and 30 seconds." });
        return;
      }
      safeMediaBase64 = mediaBase64;
      safeMediaMime = mediaMimeType.slice(0, 80);
      safeDuration = Math.max(1, Math.min(30, Math.round(durationSec)));
    } else if (statusType === "voice") {
      if (
        typeof audioBase64 !== "string" ||
        audioBase64.length < 16 ||
        audioBase64.length > 3_500_000
      ) {
        res.status(400).json({ error: "Valid voice status audio is required." });
        return;
      }
      if (typeof durationSec === "number" && (durationSec <= 0 || durationSec > 30)) {
        res.status(400).json({ error: "Status voice note must be 30 seconds or less." });
        return;
      }
      safeAudioBase64 = audioBase64;
      safeAudioMime =
        typeof audioMimeType === "string" && audioMimeType.trim()
          ? audioMimeType.slice(0, 80)
          : "audio/webm";
      safeDuration =
        typeof durationSec === "number" && Number.isFinite(durationSec)
          ? Math.max(1, Math.min(30, Math.round(durationSec)))
          : 5;
    }

    const status = store.addStatus(req.userId!, {
      type: statusType,
      text: cleanText,
      mood: cleanMood,
      bgStyle: cleanBg,
      mediaBase64: safeMediaBase64,
      mediaMimeType: safeMediaMime,
      audioBase64: safeAudioBase64,
      audioMimeType: safeAudioMime,
      durationSec: safeDuration,
      sizeBytes: typeof sizeBytes === "number" && Number.isFinite(sizeBytes) ? Math.max(0, Math.round(sizeBytes)) : undefined,
      privacy: statusPrivacy,
      allowShare: allowShare !== false,
    });
    res.status(201).json({ status });
  });

  app.delete("/api/statuses/:statusId", requireAuth, (req: AuthedRequest, res: Response) => {
    const statusId = req.params.statusId;
    if (!statusId) {
      res.status(400).json({ error: "Status ID is required." });
      return;
    }
    const deleted = store.deleteStatus(req.userId!, statusId);
    if (!deleted) {
      res.status(404).json({ error: "Status not found or not permitted." });
      return;
    }
    res.json({ success: true, statusId });
  });

  // --- Messaging Routes ---
  app.get("/api/messages/item/:messageId/media", requireAuth, (req: AuthedRequest, res: Response) => {
    const messageId = req.params.messageId;
    if (!messageId) {
      res.status(400).json({ error: "Message ID is required." });
      return;
    }
    const result = store.getMessageMedia(req.userId!, messageId);
    if (result.status !== 200) {
      res.status(result.status).json(result);
      return;
    }
    res.json({
      mediaBase64: result.mediaBase64,
      mediaMimeType: result.mediaMimeType,
      fileName: result.fileName,
      fileSize: result.fileSize,
      mediaQuality: result.mediaQuality,
      expiresAt: result.expiresAt,
    });
  });

  app.delete("/api/messages/item/:messageId", requireAuth, (req: AuthedRequest, res: Response) => {
    const messageId = req.params.messageId;
    if (!messageId) {
      res.status(400).json({ error: "Message ID is required." });
      return;
    }
    const { deleted, message } = store.deleteSingleMessage(req.userId!, messageId);
    if (!deleted || !message) {
      res.status(404).json({ error: "Message not found or not permitted." });
      return;
    }

    const payload = {
      messageId: message.id,
      conversationId: message.conversationId,
      senderId: message.senderId,
      receiverId: message.receiverId,
      isGroup: Boolean(message.isGroup),
    };

    if (message.isGroup) {
      const grp = store.getGroupById(message.receiverId);
      if (grp) {
        for (const memberId of grp.memberIds) {
          sendToUser(memberId, "message:deleted", payload);
        }
      }
    } else {
      sendToUser(message.senderId, "message:deleted", payload);
      sendToUser(message.receiverId, "message:deleted", payload);
    }

    res.json({ success: true, messageId: message.id });
  });

  app.get("/api/messages/:peerId", requireAuth, (req: AuthedRequest, res: Response) => {
    const peerId = req.params.peerId;
    const isGroup = peerId.startsWith("grp_");
    if (isGroup) {
      const grp = store.getGroupById(peerId);
      if (!grp || !grp.memberIds.includes(req.userId!)) {
        res.status(404).json({ error: "Group not found." });
        return;
      }
    } else if (!store.getUserById(peerId)) {
      res.status(404).json({ error: "Recipient not found." });
      return;
    }
    const messages = store.getMessagesBetween(req.userId!, peerId);
    res.json({ messages });
  });

  app.post("/api/messages", requireAuth, (req: AuthedRequest, res: Response) => {
    const {
      receiverId,
      type,
      text,
      audioBase64,
      audioMimeType,
      durationSec,
      mediaBase64,
      mediaMimeType,
      mediaQuality,
      viewOnce,
      fileName,
      fileSize,
      location,
      sharedContact,
      callType,
      replyTo,
      forwarded,
    } = req.body ?? {};

    if (typeof receiverId !== "string") {
      res.status(400).json({ error: "Invalid receiverId." });
      return;
    }

    const isGroup = receiverId.startsWith("grp_");
    const group = isGroup ? store.getGroupById(receiverId) : undefined;
    if (isGroup) {
      if (!group || !group.memberIds.includes(req.userId!)) {
        res.status(404).json({ error: "Group does not exist." });
        return;
      }
    } else {
      if (!store.getUserById(receiverId)) {
        res.status(404).json({ error: "Recipient user does not exist." });
        return;
      }
      if (receiverId === req.userId) {
        res.status(400).json({ error: "Cannot send message to yourself." });
        return;
      }
      if (store.isBlockedBetween(req.userId!, receiverId)) {
        res.status(403).json({ error: "Messaging is blocked between these users." });
        return;
      }
    }

    const allowedTypes: MessageType[] = [
      "text",
      "voice",
      "image",
      "video",
      "file",
      "location",
      "contact",
      "missed_call",
    ];
    const msgType: MessageType = allowedTypes.includes(type) ? type : "text";

    if (msgType === "text") {
      if (typeof text !== "string" || !text.trim() || text.length > 4000) {
        res.status(400).json({ error: "Message text must be between 1 and 4000 characters." });
        return;
      }
    } else if (msgType === "voice") {
      if (typeof audioBase64 !== "string" || audioBase64.length < 20 || audioBase64.length > 6_000_000) {
        res.status(400).json({ error: "Valid audio payload under 4.5MB is required for voice messages." });
        return;
      }
    } else if (msgType === "image" || msgType === "video" || msgType === "file") {
      const maxLen = msgType === "video" ? 14_500_000 : 7_500_000;
      if (typeof mediaBase64 !== "string" || mediaBase64.length < 10 || mediaBase64.length > maxLen) {
        res.status(400).json({ error: "File payload is missing or exceeds the size limit." });
        return;
      }
    } else if (msgType === "location") {
      if (
        !location ||
        typeof location.lat !== "number" ||
        typeof location.lng !== "number" ||
        !Number.isFinite(location.lat) ||
        !Number.isFinite(location.lng)
      ) {
        res.status(400).json({ error: "Valid latitude and longitude are required." });
        return;
      }
    } else if (msgType === "contact") {
      if (
        !sharedContact ||
        typeof sharedContact.name !== "string" ||
        typeof sharedContact.phone !== "string" ||
        !sharedContact.name.trim()
      ) {
        res.status(400).json({ error: "Valid shared contact details are required." });
        return;
      }
    }

    const peerOnline = isGroup ? true : isUserOnline(receiverId);
    const captionText = typeof text === "string" ? text.trim().slice(0, 2000) : "";

    const safeReplyTo =
      replyTo &&
      typeof replyTo === "object" &&
      typeof replyTo.id === "string" &&
      typeof replyTo.senderName === "string"
        ? {
            id: replyTo.id.slice(0, 64),
            senderId: typeof replyTo.senderId === "string" ? replyTo.senderId.slice(0, 64) : "",
            senderName: replyTo.senderName.trim().slice(0, 80),
            type: allowedTypes.includes(replyTo.type) ? (replyTo.type as MessageType) : "text",
            text: typeof replyTo.text === "string" ? replyTo.text.trim().slice(0, 160) : "",
          }
        : undefined;

    const isViewOnce = (msgType === "image" || msgType === "video") && Boolean(viewOnce);

    const saved: MessageRecord = store.addMessage({
      senderId: req.userId!,
      receiverId,
      type: msgType,
      text:
        msgType === "missed_call"
          ? callType === "video"
            ? "Missed Video Call"
            : "Missed Audio Call"
          : captionText,
      audioBase64: msgType === "voice" ? audioBase64 : undefined,
      audioMimeType:
        msgType === "voice" && typeof audioMimeType === "string"
          ? audioMimeType
          : undefined,
      durationSec:
        msgType === "voice" && typeof durationSec === "number"
          ? Math.max(1, Math.min(300, Math.round(durationSec)))
          : undefined,
      mediaBase64:
        msgType === "image" || msgType === "video" || msgType === "file"
          ? mediaBase64
          : undefined,
      mediaMimeType:
        (msgType === "image" || msgType === "video" || msgType === "file") &&
        typeof mediaMimeType === "string"
          ? mediaMimeType.slice(0, 120)
          : undefined,
      mediaQuality:
        msgType === "image" || msgType === "video"
          ? mediaQuality === "hd"
            ? "hd"
            : "normal"
          : undefined,
      viewOnce: isViewOnce || undefined,
      viewOnceViewed: isViewOnce ? false : undefined,
      fileName:
        (msgType === "image" || msgType === "video" || msgType === "file") &&
        typeof fileName === "string"
          ? fileName.trim().slice(0, 180)
          : undefined,
      fileSize:
        (msgType === "image" || msgType === "video" || msgType === "file") &&
        typeof fileSize === "number"
          ? Math.max(0, Math.round(fileSize))
          : undefined,
      location:
        msgType === "location"
          ? {
              lat: Number(location.lat.toFixed(6)),
              lng: Number(location.lng.toFixed(6)),
              label:
                typeof location.label === "string"
                  ? location.label.trim().slice(0, 180)
                  : undefined,
            }
          : undefined,
      sharedContact:
        msgType === "contact"
          ? {
              id: typeof sharedContact.id === "string" ? sharedContact.id.slice(0, 64) : "",
              name: sharedContact.name.trim().slice(0, 80),
              phone: sharedContact.phone.trim().slice(0, 40),
            }
          : undefined,
      callType:
        msgType === "missed_call"
          ? callType === "video"
            ? "video"
            : "audio"
          : undefined,
      replyTo: safeReplyTo,
      forwarded: Boolean(forwarded),
      status: peerOnline ? "delivered" : "sent",
    });

    const clientSafe = store.toSafeMessageForClient(saved);

    if (isGroup && group) {
      for (const memberId of group.memberIds) {
        sendToUser(memberId, "message:new", clientSafe);
      }
    } else {
      sendToUser(receiverId, "message:new", clientSafe);
      sendToUser(req.userId!, "message:new", clientSafe);
    }

    res.status(201).json({ message: clientSafe });
  });

  app.delete("/api/messages/:peerId", requireAuth, (req: AuthedRequest, res: Response) => {
    const peerId = req.params.peerId;
    const isGroup = peerId.startsWith("grp_");
    if (isGroup) {
      const grp = store.getGroupById(peerId);
      if (!grp || !grp.memberIds.includes(req.userId!)) {
        res.status(404).json({ error: "Group not found." });
        return;
      }
    } else if (!store.getUserById(peerId)) {
      res.status(404).json({ error: "Recipient not found." });
      return;
    }
    store.clearChatHistory(req.userId!, peerId);
    res.json({ success: true });
  });

  app.post("/api/chat-ai", requireAuth, async (req: AuthedRequest, res: Response) => {
    const { prompt, targetLanguage, recentMessages } = req.body ?? {};
    if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 2000) {
      res.status(400).json({ error: "Please enter a question or prompt for SUR AI." });
      return;
    }
    const lang: LanguageCode = isValidLanguage(targetLanguage) ? targetLanguage : "en";
    const recent = Array.isArray(recentMessages)
      ? recentMessages
          .filter((m): m is string => typeof m === "string" && m.trim().length > 0)
          .slice(-6)
      : undefined;
    try {
      const result = await askSurAiWithGemini({
        prompt: prompt.trim(),
        targetLanguage: lang,
        recentMessages: recent,
      });
      res.json(result);
    } catch (err: unknown) {
      console.error("SUR AI error:", err);
      const message = err instanceof Error ? err.message : "SUR AI is busy right now.";
      res.status(502).json({ error: message });
    }
  });

  app.post("/api/messages/seen", requireAuth, (req: AuthedRequest, res: Response) => {
    const { peerId } = req.body ?? {};
    if (typeof peerId !== "string") {
      res.status(400).json({ error: "Valid peerId is required." });
      return;
    }
    const updatedIds = store.markMessagesSeen(req.userId!, peerId);
    if (updatedIds.length > 0 && !peerId.startsWith("grp_")) {
      sendToUser(peerId, "message:status", {
        messageIds: updatedIds,
        status: "seen",
        peerId: req.userId,
      });
    }
    res.json({ updatedIds });
  });

  // --- Translation & Voice Translation Routes (Server-Side Gemini API) ---
  app.post("/api/translate/text", requireAuth, async (req: AuthedRequest, res: Response) => {
    const { text, targetLanguage } = req.body ?? {};
    if (typeof text !== "string" || !text.trim() || text.length > 4000) {
      res.status(400).json({ error: "Valid text to translate is required." });
      return;
    }
    if (!isValidLanguage(targetLanguage)) {
      res.status(400).json({ error: "Target language must be en, bn, ar, ur, hi, or es." });
      return;
    }
    try {
      const result = await translateTextWithGemini(text.trim(), targetLanguage);
      res.json(result);
    } catch (err: unknown) {
      console.error("Text translation error:", err);
      const message = err instanceof Error ? err.message : "Translation failed.";
      res.status(502).json({ error: message });
    }
  });

  app.post("/api/tts", requireAuth, async (req: AuthedRequest, res: Response) => {
    const { text, targetLanguage, voiceGender } = req.body ?? {};
    if (typeof text !== "string" || !text.trim() || text.length > 2000) {
      res.status(400).json({ error: "Valid text is required for speech output." });
      return;
    }
    if (!isValidLanguage(targetLanguage)) {
      res.status(400).json({ error: "Language must be en, bn, ar, ur, hi, or es." });
      return;
    }
    const cleanGender = voiceGender === "male" ? "male" : "female";
    try {
      const audio = await synthesizeSpeechWithGemini(text.trim(), targetLanguage, cleanGender);
      res.json(audio);
    } catch (err: unknown) {
      console.error("TTS error:", err);
      const message = err instanceof Error ? err.message : "Speech generation failed.";
      res.status(502).json({ error: message });
    }
  });

  app.post("/api/translate/voice", requireAuth, async (req: AuthedRequest, res: Response) => {
    const { audioBase64, mimeType, targetLanguage, includeAudio, voiceGender } = req.body ?? {};
    if (typeof audioBase64 !== "string" || audioBase64.length < 20 || audioBase64.length > 12_000_000) {
      res.status(400).json({ error: "Valid voice audio payload is required." });
      return;
    }
    if (!isValidLanguage(targetLanguage)) {
      res.status(400).json({ error: "Target language must be en, bn, ar, ur, hi, or es." });
      return;
    }
    const cleanGender = voiceGender === "male" ? "male" : "female";
    try {
      const result = await translateVoiceWithGemini({
        audioBase64,
        mimeType: typeof mimeType === "string" ? mimeType : "audio/webm",
        targetLanguage,
        includeAudio: includeAudio !== false,
        voiceGender: cleanGender,
      });
      res.json(result);
    } catch (err: unknown) {
      console.error("Voice translation error:", err);
      const message = err instanceof Error ? err.message : "Voice translation failed.";
      res.status(502).json({ error: message });
    }
  });

  app.post("/api/media/upload", requireAuth, async (req: AuthedRequest, res: Response) => {
    const { base64, mimeType, fileName, folder, tags } = req.body ?? {};
    if (typeof base64 !== "string" || base64.length < 8 || base64.length > 15_000_000) {
      res.status(400).json({ error: "Valid media payload is required." });
      return;
    }
    const contentType =
      typeof mimeType === "string" && mimeType.trim()
        ? mimeType.split(";")[0].trim()
        : "image/jpeg";
    const lower = contentType.toLowerCase();
    const resourceType = lower.startsWith("image/")
      ? "image"
      : lower.startsWith("video/") || lower.startsWith("audio/")
        ? "video"
        : "auto";
    const cleanBase64 = base64.includes(",") ? base64.split(",")[1] : base64;

    try {
      const bytes = Buffer.from(cleanBase64, "base64");
      const blob = new Blob([bytes], { type: contentType });
      const formData = new FormData();
      formData.append(
        "file",
        blob,
        typeof fileName === "string" && fileName.trim() ? fileName.slice(0, 100) : `sur_${Date.now()}`
      );
      formData.append("upload_preset", "sur_unsigned");
      formData.append(
        "folder",
        typeof folder === "string" && folder.trim() ? folder.slice(0, 80) : "sur/chat_media"
      );
      formData.append(
        "tags",
        typeof tags === "string" && tags.trim() ? tags.slice(0, 80) : "sur_chat,ttl_30d"
      );

      const endpoint = `https://api.cloudinary.com/v1_1/ikl4vufs/${resourceType}/upload`;
      const upstream = await fetch(endpoint, {
        method: "POST",
        body: formData,
        signal: AbortSignal.timeout(30000),
      });
      const data = (await upstream.json().catch(() => ({}))) as {
        secure_url?: string;
        delete_token?: string;
        error?: { message?: string };
      };
      if (!upstream.ok || !data.secure_url) {
        res.status(502).json({ error: data?.error?.message || "Media upload failed." });
        return;
      }

      let finalUrl = data.secure_url;
      if (resourceType === "image" && finalUrl.includes("/image/upload/")) {
        finalUrl = finalUrl.replace("/image/upload/", "/image/upload/q_auto,f_auto/");
      } else if (
        resourceType === "video" &&
        lower.startsWith("video/") &&
        finalUrl.includes("/video/upload/")
      ) {
        finalUrl = finalUrl.replace("/video/upload/", "/video/upload/q_auto/");
      }
      res.json({ secureUrl: finalUrl, deleteToken: data.delete_token });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Media upload failed.";
      res.status(502).json({ error: msg });
    }
  });

  // --- Authenticated High-Priority FCM Push Relay (Android killed/background delivery) ---
  app.post("/api/push/send", async (req: Request, res: Response) => {
    const projectId = getConfiguredFcmProjectId();
    if (!projectId) {
      res.json({ ok: false, configured: false });
      return;
    }

    const authHeader = String(req.headers.authorization || "");
    const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!bearerMatch || !bearerMatch[1]) {
      res.status(401).json({ error: "Authentication required." });
      return;
    }

    const callerUid = await verifyFirebaseTokenForPush(bearerMatch[1].trim(), projectId);
    if (!callerUid) {
      res.status(401).json({ error: "Invalid authentication token." });
      return;
    }

    const body = (req.body || {}) as {
      mode?: unknown;
      type?: unknown;
      targetUserId?: unknown;
      data?: unknown;
    };
    const mode = body.mode === "check_block" ? "check_block" : "push";
    const targetUserId =
      typeof body.targetUserId === "string" ? body.targetUserId.trim() : "";
    if (!/^[a-zA-Z0-9_-]{4,128}$/.test(targetUserId)) {
      res.status(400).json({ error: "Invalid targetUserId." });
      return;
    }

    if (mode === "check_block") {
      try {
        const result = await checkRecipientBlockedServerSide({
          callerUid,
          targetUserId,
        });
        res.json(result);
      } catch {
        res.status(502).json({ ok: false, error: "Block verification failed." });
      }
      return;
    }

    const pushType = body.type === "call" || body.type === "message" ? body.type : null;
    if (!pushType) {
      res.status(400).json({ error: "Invalid push payload." });
      return;
    }
    if (targetUserId === callerUid) {
      res.json({ ok: false, reason: "self" });
      return;
    }

    const rawData =
      body.data && typeof body.data === "object" && !Array.isArray(body.data)
        ? (body.data as Record<string, unknown>)
        : {};
    const sanitizedData: Record<string, string> = {};
    for (const [k, v] of Object.entries(rawData)) {
      if (typeof v === "string" && /^[a-zA-Z0-9_]{1,40}$/.test(k)) {
        sanitizedData[k] = v;
      }
    }

    try {
      const result = await sendHighPriorityFcmPush({
        callerUid,
        targetUserId,
        type: pushType,
        data: sanitizedData,
      });
      res.json(result);
    } catch {
      res.status(502).json({ ok: false, error: "Push delivery failed." });
    }
  });

  // --- Vite Dev Middleware / Production Static Hosting ---
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.resolve(distDir, "index.html"));
    });
  }

  setInterval(() => {
    store.purgeExpiredMedia();
    store.purgeExpiredStatuses();
  }, 15 * 60 * 1000).unref();

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`SUR server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Fatal error starting SUR server:", err);
  process.exit(1);
});
