import type {
  ContactItem,
  LanguageCode,
  MediaQuality,
  Message,
  MessageStatus,
  ReplyPreview,
  StatusBgStyle,
  StatusPost,
  StatusPrivacy,
  StatusType,
  TextTranslationResult,
  User,
  UserFileItem,
  VoiceTranslationResult,
} from "../types/chat";
import { apiUrl, isStandaloneNative, wsUrl } from "../utils/apiUrl";
import { localStore } from "./localStore";

export interface RealtimeHandlers {
  onNewMessage?: (msg: Message) => void;
  onMessageDeleted?: (payload: {
    messageId: string;
    conversationId: string;
    senderId: string;
    receiverId: string;
    isGroup: boolean;
  }) => void;
  onStatusUpdate?: (payload: {
    messageIds: string[];
    status: MessageStatus;
    peerId: string;
  }) => void;
  onPresenceUpdate?: (payload: {
    userId: string;
    online: boolean;
    lastSeenAt: number;
  }) => void;
  onReconnect?: () => void;
}

async function parseJsonResponse<T>(res: Response, fallbackError: string): Promise<T> {
  const raw = await res.text();
  let parsed: Record<string, unknown> | null = null;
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
    const errMsg = typeof parsed?.error === "string" ? parsed.error : fallbackError;
    throw new Error(errMsg);
  }
  return parsed as T;
}

class SurDatabaseService {
  private authHeaders(token: string): Record<string, string> {
    return {
      "Content-Type": "application/json",
      "X-Requested-With": "SUR-App",
      Authorization: `Bearer ${token}`,
    };
  }

  async fetchContacts(token: string): Promise<ContactItem[]> {
    if (isStandaloneNative()) {
      return localStore.fetchContacts(token);
    }
    const res = await fetch(apiUrl("/api/contacts"), {
      credentials: "include",
      headers: {
        "X-Requested-With": "SUR-App",
        Authorization: `Bearer ${token}`,
      },
    });
    const data = await parseJsonResponse<{ contacts: ContactItem[] }>(
      res,
      "Failed to load contacts."
    );
    return data.contacts;
  }

  async fetchDirectoryUsers(token: string): Promise<User[]> {
    if (isStandaloneNative()) {
      return localStore.fetchDirectoryUsers(token);
    }
    const res = await fetch(apiUrl("/api/users/directory"), {
      credentials: "include",
      headers: {
        "X-Requested-With": "SUR-App",
        Authorization: `Bearer ${token}`,
      },
    });
    const data = await parseJsonResponse<{ users: User[] }>(
      res,
      "Failed to load SUR directory."
    );
    return data.users;
  }

  async searchUsersByPhone(token: string, phoneQuery: string): Promise<User[]> {
    if (isStandaloneNative()) {
      return localStore.searchUsersByPhone(token, phoneQuery);
    }
    const res = await fetch(
      apiUrl(`/api/users/search?phone=${encodeURIComponent(phoneQuery)}`),
      {
        credentials: "include",
        headers: {
          "X-Requested-With": "SUR-App",
          Authorization: `Bearer ${token}`,
        },
      }
    );
    const data = await parseJsonResponse<{ users: User[] }>(res, "Search failed.");
    return data.users;
  }

  async addContact(token: string, contactUserId: string): Promise<User | null> {
    if (isStandaloneNative()) {
      return localStore.addContact(token, contactUserId);
    }
    const res = await fetch(apiUrl("/api/contacts/add"), {
      method: "POST",
      credentials: "include",
      headers: this.authHeaders(token),
      body: JSON.stringify({ contactUserId }),
    });
    const data = await parseJsonResponse<{ contact?: User | null }>(
      res,
      "Failed to add contact."
    );
    return data.contact || null;
  }

  async fetchBlockedUsers(token: string): Promise<User[]> {
    if (isStandaloneNative()) {
      return localStore.fetchBlockedUsers(token);
    }
    const res = await fetch(apiUrl("/api/contacts/blocked"), {
      credentials: "include",
      headers: {
        "X-Requested-With": "SUR-App",
        Authorization: `Bearer ${token}`,
      },
    });
    const data = await parseJsonResponse<{ users: User[] }>(
      res,
      "Failed to load blocked users."
    );
    return data.users;
  }

  async blockUser(token: string, targetUserId: string): Promise<User[]> {
    if (isStandaloneNative()) {
      return localStore.blockUser(token, targetUserId);
    }
    const res = await fetch(apiUrl("/api/contacts/block"), {
      method: "POST",
      credentials: "include",
      headers: this.authHeaders(token),
      body: JSON.stringify({ targetUserId }),
    });
    const data = await parseJsonResponse<{ users: User[] }>(
      res,
      "Failed to block user."
    );
    return data.users;
  }

  async unblockUser(token: string, targetUserId: string): Promise<User[]> {
    if (isStandaloneNative()) {
      return localStore.unblockUser(token, targetUserId);
    }
    const res = await fetch(apiUrl("/api/contacts/unblock"), {
      method: "POST",
      credentials: "include",
      headers: this.authHeaders(token),
      body: JSON.stringify({ targetUserId }),
    });
    const data = await parseJsonResponse<{ users: User[] }>(
      res,
      "Failed to unblock user."
    );
    return data.users;
  }

  async fetchUserFiles(
    token: string
  ): Promise<{ files: UserFileItem[]; storageBytes: number }> {
    if (isStandaloneNative()) {
      return localStore.fetchUserFiles(token);
    }
    const res = await fetch(apiUrl("/api/files"), {
      credentials: "include",
      headers: {
        "X-Requested-With": "SUR-App",
        Authorization: `Bearer ${token}`,
      },
    });
    return parseJsonResponse<{ files: UserFileItem[]; storageBytes: number }>(
      res,
      "Failed to load files."
    );
  }

  async deleteUserFile(
    token: string,
    messageId: string
  ): Promise<{ files: UserFileItem[]; storageBytes: number }> {
    if (isStandaloneNative()) {
      return localStore.deleteUserFile(token, messageId);
    }
    const res = await fetch(apiUrl(`/api/files/${encodeURIComponent(messageId)}`), {
      method: "DELETE",
      credentials: "include",
      headers: {
        "X-Requested-With": "SUR-App",
        Authorization: `Bearer ${token}`,
      },
    });
    return parseJsonResponse<{ files: UserFileItem[]; storageBytes: number }>(
      res,
      "Failed to delete file."
    );
  }

  async createGroup(
    token: string,
    name: string,
    memberIds: string[]
  ): Promise<{ id: string; name: string }> {
    if (isStandaloneNative()) {
      return localStore.createGroup(token, name, memberIds);
    }
    const res = await fetch(apiUrl("/api/groups"), {
      method: "POST",
      credentials: "include",
      headers: this.authHeaders(token),
      body: JSON.stringify({ name, memberIds }),
    });
    const data = await parseJsonResponse<{ group: { id: string; name: string } }>(
      res,
      "Failed to create group."
    );
    return data.group;
  }

  async addGroupMembers(
    token: string,
    groupId: string,
    memberIds: string[]
  ): Promise<{ group: { id: string; name: string; memberIds: string[] }; message: Message | null }> {
    if (isStandaloneNative()) {
      return localStore.addGroupMembers(token, groupId, memberIds);
    }
    const res = await fetch(apiUrl(`/api/groups/${encodeURIComponent(groupId)}/members`), {
      method: "POST",
      credentials: "include",
      headers: this.authHeaders(token),
      body: JSON.stringify({ memberIds }),
    });
    return parseJsonResponse<{
      group: { id: string; name: string; memberIds: string[] };
      message: Message | null;
    }>(res, "Failed to add members.");
  }

  async fetchStatuses(token: string): Promise<StatusPost[]> {
    if (isStandaloneNative()) {
      return localStore.fetchStatuses(token);
    }
    const res = await fetch(apiUrl("/api/statuses"), {
      credentials: "include",
      headers: {
        "X-Requested-With": "SUR-App",
        Authorization: `Bearer ${token}`,
      },
    });
    const data = await parseJsonResponse<{ statuses: StatusPost[] }>(
      res,
      "Failed to load status updates."
    );
    return data.statuses;
  }

  async postStatus(
    token: string,
    payload:
      | string
      | {
          type: StatusType;
          text: string;
          mood?: string;
          bgStyle?: StatusBgStyle;
          mediaBase64?: string;
          mediaMimeType?: string;
          audioBase64?: string;
          audioMimeType?: string;
          durationSec?: number;
          sizeBytes?: number;
          privacy: StatusPrivacy;
          allowShare: boolean;
        }
  ): Promise<StatusPost> {
    if (isStandaloneNative()) {
      return localStore.postStatus(token, payload);
    }
    const body =
      typeof payload === "string"
        ? { type: "text", text: payload, privacy: "friends", allowShare: true }
        : payload;
    const res = await fetch(apiUrl("/api/statuses"), {
      method: "POST",
      credentials: "include",
      headers: this.authHeaders(token),
      body: JSON.stringify(body),
    });
    const data = await parseJsonResponse<{ status: StatusPost }>(
      res,
      "Failed to share status."
    );
    return data.status;
  }

  async deleteStatus(token: string, statusId: string): Promise<void> {
    if (isStandaloneNative()) {
      localStore.deleteStatus(token, statusId);
      return;
    }
    const res = await fetch(apiUrl(`/api/statuses/${encodeURIComponent(statusId)}`), {
      method: "DELETE",
      credentials: "include",
      headers: {
        "X-Requested-With": "SUR-App",
        Authorization: `Bearer ${token}`,
      },
    });
    await parseJsonResponse<{ success: boolean }>(res, "Failed to delete status.");
  }

  async fetchMessages(token: string, peerId: string): Promise<Message[]> {
    if (isStandaloneNative()) {
      return localStore.fetchMessages(token, peerId);
    }
    const res = await fetch(apiUrl(`/api/messages/${encodeURIComponent(peerId)}`), {
      credentials: "include",
      headers: {
        "X-Requested-With": "SUR-App",
        Authorization: `Bearer ${token}`,
      },
    });
    const data = await parseJsonResponse<{ messages: Message[] }>(
      res,
      "Failed to load messages."
    );
    return data.messages;
  }

  async fetchMessageMedia(
    token: string,
    messageId: string
  ): Promise<{
    mediaBase64: string;
    mediaMimeType?: string;
    fileName?: string;
    fileSize?: number;
    mediaQuality?: MediaQuality;
    expiresAt?: number;
  }> {
    if (isStandaloneNative()) {
      return localStore.fetchMessageMedia(token, messageId);
    }
    const res = await fetch(
      apiUrl(`/api/messages/item/${encodeURIComponent(messageId)}/media`),
      {
        credentials: "include",
        headers: {
          "X-Requested-With": "SUR-App",
          Authorization: `Bearer ${token}`,
        },
      }
    );
    return parseJsonResponse(res, "Failed to download media.");
  }

  async deleteMessage(token: string, messageId: string): Promise<void> {
    if (isStandaloneNative()) {
      localStore.deleteMessage(token, messageId);
      return;
    }
    const res = await fetch(apiUrl(`/api/messages/item/${encodeURIComponent(messageId)}`), {
      method: "DELETE",
      credentials: "include",
      headers: {
        "X-Requested-With": "SUR-App",
        Authorization: `Bearer ${token}`,
      },
    });
    await parseJsonResponse<{ success: boolean }>(res, "Failed to delete message.");
  }

  async sendTextMessage(
    token: string,
    receiverId: string,
    text: string,
    options?: { replyTo?: ReplyPreview; forwarded?: boolean }
  ): Promise<Message> {
    if (isStandaloneNative()) {
      return localStore.sendTextMessage(token, receiverId, text, options);
    }
    const res = await fetch(apiUrl("/api/messages"), {
      method: "POST",
      credentials: "include",
      headers: this.authHeaders(token),
      body: JSON.stringify({
        receiverId,
        type: "text",
        text,
        replyTo: options?.replyTo,
        forwarded: options?.forwarded,
      }),
    });
    const data = await parseJsonResponse<{ message: Message }>(
      res,
      "Failed to send message."
    );
    return data.message;
  }

  async sendVoiceMessage(
    token: string,
    receiverId: string,
    audioBase64: string,
    audioMimeType: string,
    durationSec: number,
    text?: string,
    options?: { replyTo?: ReplyPreview; forwarded?: boolean }
  ): Promise<Message> {
    if (isStandaloneNative()) {
      return localStore.sendVoiceMessage(
        token,
        receiverId,
        audioBase64,
        audioMimeType,
        durationSec,
        text,
        options
      );
    }
    const res = await fetch(apiUrl("/api/messages"), {
      method: "POST",
      credentials: "include",
      headers: this.authHeaders(token),
      body: JSON.stringify({
        receiverId,
        type: "voice",
        audioBase64,
        audioMimeType,
        durationSec,
        text: text || "",
        replyTo: options?.replyTo,
        forwarded: options?.forwarded,
      }),
    });
    const data = await parseJsonResponse<{ message: Message }>(
      res,
      "Failed to send voice message."
    );
    return data.message;
  }

  async sendMediaMessage(
    token: string,
    receiverId: string,
    payload: {
      type: "image" | "video" | "file";
      mediaBase64: string;
      mediaMimeType: string;
      mediaQuality?: MediaQuality;
      fileName: string;
      fileSize: number;
      text?: string;
      replyTo?: ReplyPreview;
      forwarded?: boolean;
    }
  ): Promise<Message> {
    if (isStandaloneNative()) {
      return localStore.sendMediaMessage(token, receiverId, payload);
    }
    const res = await fetch(apiUrl("/api/messages"), {
      method: "POST",
      credentials: "include",
      headers: this.authHeaders(token),
      body: JSON.stringify({ receiverId, ...payload }),
    });
    const data = await parseJsonResponse<{ message: Message }>(
      res,
      "Failed to send attachment."
    );
    return data.message;
  }

  async sendLocationMessage(
    token: string,
    receiverId: string,
    location: { lat: number; lng: number; label?: string },
    options?: { replyTo?: ReplyPreview; forwarded?: boolean }
  ): Promise<Message> {
    if (isStandaloneNative()) {
      return localStore.sendLocationMessage(token, receiverId, location, options);
    }
    const res = await fetch(apiUrl("/api/messages"), {
      method: "POST",
      credentials: "include",
      headers: this.authHeaders(token),
      body: JSON.stringify({
        receiverId,
        type: "location",
        text: location.label || "Shared Location",
        location,
        replyTo: options?.replyTo,
        forwarded: options?.forwarded,
      }),
    });
    const data = await parseJsonResponse<{ message: Message }>(
      res,
      "Failed to share location."
    );
    return data.message;
  }

  async sendContactMessage(
    token: string,
    receiverId: string,
    sharedContact: { id: string; name: string; phone: string },
    options?: { replyTo?: ReplyPreview; forwarded?: boolean }
  ): Promise<Message> {
    if (isStandaloneNative()) {
      return localStore.sendContactMessage(token, receiverId, sharedContact, options);
    }
    const res = await fetch(apiUrl("/api/messages"), {
      method: "POST",
      credentials: "include",
      headers: this.authHeaders(token),
      body: JSON.stringify({
        receiverId,
        type: "contact",
        text: sharedContact.name,
        sharedContact,
        replyTo: options?.replyTo,
        forwarded: options?.forwarded,
      }),
    });
    const data = await parseJsonResponse<{ message: Message }>(
      res,
      "Failed to share contact."
    );
    return data.message;
  }

  async sendMissedCallMessage(
    token: string,
    receiverId: string,
    callType: "audio" | "video"
  ): Promise<Message> {
    if (isStandaloneNative()) {
      return localStore.sendMissedCallMessage(token, receiverId, callType);
    }
    const res = await fetch(apiUrl("/api/messages"), {
      method: "POST",
      credentials: "include",
      headers: this.authHeaders(token),
      body: JSON.stringify({
        receiverId,
        type: "missed_call",
        callType,
        text: callType === "video" ? "Missed Video Call" : "Missed Audio Call",
      }),
    });
    const data = await parseJsonResponse<{ message: Message }>(
      res,
      "Failed to log missed call."
    );
    return data.message;
  }

  async clearChatHistory(token: string, peerId: string): Promise<void> {
    if (isStandaloneNative()) {
      localStore.clearChatHistory(token, peerId);
      return;
    }
    const res = await fetch(apiUrl(`/api/messages/${encodeURIComponent(peerId)}`), {
      method: "DELETE",
      credentials: "include",
      headers: {
        "X-Requested-With": "SUR-App",
        Authorization: `Bearer ${token}`,
      },
    });
    await parseJsonResponse<{ success: boolean }>(res, "Failed to clear chat history.");
  }

  async askSurAi(
    token: string,
    prompt: string,
    targetLanguage: LanguageCode,
    recentMessages?: string[]
  ): Promise<{ reply: string }> {
    if (isStandaloneNative()) {
      return localStore.askSurAi(prompt, targetLanguage);
    }
    const res = await fetch(apiUrl("/api/chat-ai"), {
      method: "POST",
      credentials: "include",
      headers: this.authHeaders(token),
      body: JSON.stringify({ prompt, targetLanguage, recentMessages }),
    });
    return parseJsonResponse<{ reply: string }>(res, "SUR AI could not respond.");
  }

  async markSeen(token: string, peerId: string): Promise<void> {
    if (isStandaloneNative()) {
      localStore.markSeen(token, peerId);
      return;
    }
    await fetch(apiUrl("/api/messages/seen"), {
      method: "POST",
      credentials: "include",
      headers: this.authHeaders(token),
      body: JSON.stringify({ peerId }),
    });
  }

  async translateText(
    token: string,
    text: string,
    targetLanguage: LanguageCode
  ): Promise<TextTranslationResult> {
    if (isStandaloneNative()) {
      return localStore.translateText(text, targetLanguage);
    }
    const res = await fetch(apiUrl("/api/translate/text"), {
      method: "POST",
      credentials: "include",
      headers: this.authHeaders(token),
      body: JSON.stringify({ text, targetLanguage }),
    });
    return parseJsonResponse<TextTranslationResult>(res, "Translation failed.");
  }

  async translateVoice(
    token: string,
    audioBase64: string,
    mimeType: string,
    targetLanguage: LanguageCode,
    includeAudio = true
  ): Promise<VoiceTranslationResult> {
    if (isStandaloneNative()) {
      return localStore.translateVoice(audioBase64, mimeType, targetLanguage);
    }
    const res = await fetch(apiUrl("/api/translate/voice"), {
      method: "POST",
      credentials: "include",
      headers: this.authHeaders(token),
      body: JSON.stringify({ audioBase64, mimeType, targetLanguage, includeAudio }),
    });
    return parseJsonResponse<VoiceTranslationResult>(res, "Voice translation failed.");
  }

  async speakText(
    token: string,
    text: string,
    targetLanguage: LanguageCode
  ): Promise<{ audioBase64: string; mimeType: string }> {
    if (isStandaloneNative()) {
      throw new Error("Connect a SUR server URL to enable AI speech playback.");
    }
    const res = await fetch(apiUrl("/api/tts"), {
      method: "POST",
      credentials: "include",
      headers: this.authHeaders(token),
      body: JSON.stringify({ text, targetLanguage }),
    });
    return parseJsonResponse<{ audioBase64: string; mimeType: string }>(
      res,
      "Speech generation failed."
    );
  }

  connectRealtime(token: string, handlers: RealtimeHandlers): () => void {
    if (isStandaloneNative()) {
      return () => {};
    }
    let closed = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let retryDelay = 1000;
    let hasConnectedOnce = false;

    const connect = () => {
      if (closed) return;
      const socketUrl = wsUrl(`/ws?token=${encodeURIComponent(token)}`);
      ws = new WebSocket(socketUrl);

      ws.onopen = () => {
        retryDelay = 1000;
        if (hasConnectedOnce) {
          handlers.onReconnect?.();
        }
        hasConnectedOnce = true;
      };

      ws.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(String(evt.data)) as {
            event: string;
            payload: unknown;
          };
          if (parsed.event === "message:new") {
            handlers.onNewMessage?.(parsed.payload as Message);
          } else if (parsed.event === "message:deleted") {
            handlers.onMessageDeleted?.(
              parsed.payload as {
                messageId: string;
                conversationId: string;
                senderId: string;
                receiverId: string;
                isGroup: boolean;
              }
            );
          } else if (parsed.event === "message:status") {
            handlers.onStatusUpdate?.(
              parsed.payload as {
                messageIds: string[];
                status: MessageStatus;
                peerId: string;
              }
            );
          } else if (parsed.event === "presence:update") {
            handlers.onPresenceUpdate?.(
              parsed.payload as {
                userId: string;
                online: boolean;
                lastSeenAt: number;
              }
            );
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (!closed) {
          reconnectTimer = setTimeout(() => {
            retryDelay = Math.min(retryDelay * 1.5, 8000);
            connect();
          }, retryDelay);
        }
      };
    };

    connect();

    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws) ws.close();
    };
  }
}

export const dbService = new SurDatabaseService();
