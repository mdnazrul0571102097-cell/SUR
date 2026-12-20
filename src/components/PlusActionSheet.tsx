import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import jsQR from "jsqr";
import {
  ArrowLeft,
  Bell,
  BellOff,
  Camera,
  Check,
  ChevronDown,
  Copy,
  EyeOff,
  ImagePlus,
  QrCode,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { COUNTRY_CODES, formatPhoneE164 } from "../utils/phone";
import { TRANSLATIONS } from "../i18n/translations";
import { authService } from "../services/authService";
import { dbService } from "../services/dbService";
import { Avatar } from "./Avatar";
import { CountryPickerModal } from "./CountryPickerModal";
import { HideChatModal } from "./HideChatModal";
import { useBackHandler } from "../utils/backNavigation";
import { compressGroupPhotoFile } from "../utils/groupPhotoStore";
import type { ContactItem, CountryOption, LanguageCode, User } from "../types/chat";

interface PlusActionSheetProps {
  open: boolean;
  token: string;
  currentUser: User;
  contacts: ContactItem[];
  language: LanguageCode;
  onClose: () => void;
  onRefreshContacts: () => Promise<void> | void;
  onSelectChat: (peerId: string) => void;
  onOpenUser?: (user: User) => void;
  onGroupCreated?: (grp: {
    id: string;
    name: string;
    avatar?: string;
    memberCount: number;
  }) => void;
  onUserUpdated?: (user: User) => void;
  onDeleteChat?: (peerId: string, isGroup?: boolean) => Promise<void> | void;
}

const LONG_PRESS_DURATION_MS = 1000;

type SubView = "menu" | "new_contact" | "new_group" | "scan_barcode";
type BarcodeProgram = "camera" | "my_code";

export function PlusActionSheet({
  open,
  token,
  currentUser,
  contacts,
  language,
  onClose,
  onRefreshContacts,
  onSelectChat,
  onOpenUser,
  onGroupCreated,
  onUserUpdated,
  onDeleteChat,
}: PlusActionSheetProps) {
  const t = TRANSLATIONS[language];
  const [subView, setSubView] = useState<SubView>("menu");
  const [directoryUsers, setDirectoryUsers] = useState<User[]>([]);
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  const [contextUser, setContextUser] = useState<User | null>(null);
  const [hideGuideUser, setHideGuideUser] = useState<User | null>(null);
  const [deleteConfirmUser, setDeleteConfirmUser] = useState<User | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  // New Contact state
  const [country, setCountry] = useState<CountryOption>(COUNTRY_CODES[0]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [phoneQuery, setPhoneQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [searchResults, setSearchResults] = useState<User[]>([]);
  const [actionError, setActionError] = useState("");

  // New Group state
  const [groupName, setGroupName] = useState("");
  const [hasLiveGroupName, setHasLiveGroupName] = useState(false);
  const [groupPhoto, setGroupPhoto] = useState("");
  const [memberSearchQuery, setMemberSearchQuery] = useState("");
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [creatingGroup, setCreatingGroup] = useState(false);

  // QR Code 2-program state (Camera Scanner + My QR Code)
  const [qrProgram, setQrProgram] = useState<BarcodeProgram>("camera");
  const [myQrDataUrl, setMyQrDataUrl] = useState("");
  const [copiedQr, setCopiedQr] = useState(false);
  const [qrInput, setQrInput] = useState("");
  const [cameraError, setCameraError] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const [scannerRetryKey, setScannerRetryKey] = useState(0);
  const [scannedFriend, setScannedFriend] = useState<{
    user: User;
    alreadyFriend: boolean;
  } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const scanProcessingRef = useRef(false);
  const qrFileInputRef = useRef<HTMLInputElement | null>(null);
  const groupPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const groupNameInputRef = useRef<HTMLInputElement | null>(null);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdStartPosRef = useRef<{ id: string; x: number; y: number; startedAt: number } | null>(null);
  const suppressClickUserRef = useRef<string | null>(null);
  const creatingGroupRef = useRef(false);
  const composingTextRef = useRef("");

  const syncLiveGroupName = useCallback((composingHint?: string) => {
    const domVal = groupNameInputRef.current?.value ?? "";
    const effective = domVal || (composingHint ?? composingTextRef.current) || "";
    const hasText = effective.trim().length > 0;
    setHasLiveGroupName((prev) => (prev === hasText ? prev : hasText));
    if (domVal) {
      setGroupName((prev) => (prev === domVal ? prev : domVal));
    } else if (!composingHint && !composingTextRef.current) {
      setGroupName((prev) => (prev === "" ? prev : ""));
    }
  }, []);

  // Keep Create button responsive during Bengali/Arabic/Hindi/CJK IME composition
  // even when the user hasn't tapped space or committed the word yet.
  useEffect(() => {
    if (!open || subView !== "new_group") {
      composingTextRef.current = "";
      return;
    }
    const el = groupNameInputRef.current;
    const handleNativeSync = () => syncLiveGroupName();
    const handleCompUpdate = (ev: Event) => {
      const compEv = ev as CompositionEvent;
      composingTextRef.current = compEv.data || "";
      syncLiveGroupName(compEv.data || "");
    };
    const handleCompEnd = () => {
      composingTextRef.current = "";
      syncLiveGroupName("");
    };
    if (el) {
      el.addEventListener("input", handleNativeSync);
      el.addEventListener("keyup", handleNativeSync);
      el.addEventListener("change", handleNativeSync);
      el.addEventListener("paste", handleNativeSync);
      el.addEventListener("compositionstart", handleCompUpdate);
      el.addEventListener("compositionupdate", handleCompUpdate);
      el.addEventListener("compositionend", handleCompEnd);
    }
    syncLiveGroupName();
    const pollId = window.setInterval(() => {
      syncLiveGroupName();
    }, 120);
    return () => {
      window.clearInterval(pollId);
      if (el) {
        el.removeEventListener("input", handleNativeSync);
        el.removeEventListener("keyup", handleNativeSync);
        el.removeEventListener("change", handleNativeSync);
        el.removeEventListener("paste", handleNativeSync);
        el.removeEventListener("compositionstart", handleCompUpdate);
        el.removeEventListener("compositionupdate", handleCompUpdate);
        el.removeEventListener("compositionend", handleCompEnd);
      }
    };
  }, [open, subView, syncLiveGroupName]);

  const stopCamera = useCallback(() => {
    if (scanIntervalRef.current) {
      clearInterval(scanIntervalRef.current);
      scanIntervalRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useBackHandler(open, onClose, 30);
  useBackHandler(open && subView !== "menu", () => setSubView("menu"), 40);
  useBackHandler(open && Boolean(scannedFriend), () => setScannedFriend(null), 55);
  useBackHandler(open && pickerOpen, () => setPickerOpen(false), 60);
  useBackHandler(open && Boolean(contextUser), () => setContextUser(null), 65);
  useBackHandler(
    open && Boolean(deleteConfirmUser),
    () => setDeleteConfirmUser(null),
    70
  );

  // Load full SUR directory when Plus menu opens
  useEffect(() => {
    if (!open) {
      stopCamera();
      setRemovedIds([]);
      return;
    }
    let active = true;
    dbService
      .fetchDirectoryUsers(token)
      .then((users) => {
        if (active) setDirectoryUsers(users);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, token, stopCamera]);

  // Generate scannable QR code containing ONLY current user's SUR User ID (never phone number)
  useEffect(() => {
    if (!open || subView !== "scan_barcode") return;
    let active = true;
    const toDataURL =
      QRCode?.toDataURL ||
      (QRCode as unknown as { default?: { toDataURL?: typeof QRCode.toDataURL } })
        ?.default?.toDataURL;
    if (typeof toDataURL !== "function") return;
    toDataURL(`SUR:${currentUser.id}`, {
      width: 240,
      margin: 2,
      color: { dark: "#167BE0", light: "#FFFFFF" },
    })
      .then((url) => {
        if (active) setMyQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, subView, currentUser.id]);

  const directContacts = useMemo(
    () => contacts.filter((c) => !c.isGroup),
    [contacts]
  );

  const existingIds = useMemo(
    () => new Set(directContacts.map((c) => c.user.id)),
    [directContacts]
  );

  const parseSurQrPayload = (
    raw: string
  ): {
    isSurQr: boolean;
    userId?: string;
    phone?: string;
    rawValue: string;
  } => {
    const trimmed = raw.trim();
    const isSur = /^sur:/i.test(trimmed);
    const body = isSur ? trimmed.slice(4).trim() : trimmed;
    const parts = body
      .split("|")
      .map((p) => p.trim())
      .filter(Boolean);

    let userId: string | undefined;
    let phone: string | undefined;

    for (const part of parts) {
      if (/^\+?[0-9\s-]{6,20}$/.test(part)) {
        phone = part.startsWith("+")
          ? "+" + part.replace(/\D/g, "")
          : formatPhoneE164(country.dialCode, part).e164;
      } else if (/^[a-zA-Z0-9_-]{3,128}$/.test(part)) {
        userId = part;
      }
    }

    return {
      isSurQr: isSur && Boolean(userId || phone),
      userId,
      phone,
      rawValue: body,
    };
  };

  const runPhoneSearch = useCallback(
    async (rawInput: string) => {
      setActionError("");
      setScannedFriend(null);
      const trimmed = rawInput.trim();
      if (!trimmed) return;

      const parsed = parseSurQrPayload(trimmed);
      if (
        (parsed.userId && parsed.userId === currentUser.id) ||
        (parsed.phone && parsed.phone === currentUser.phone)
      ) {
        setActionError(t.plusMenu.selfBarcodeNotice);
        setSearched(false);
        setSearchResults([]);
        return;
      }

      const looksLikeIdOrSur =
        parsed.isSurQr ||
        Boolean(parsed.userId) ||
        /[a-zA-Z]/.test(parsed.rawValue);

      const query = parsed.userId
        ? parsed.userId
        : looksLikeIdOrSur
          ? parsed.rawValue
          : parsed.phone ||
            (parsed.rawValue.startsWith("+")
              ? "+" + parsed.rawValue.replace(/\D/g, "")
              : formatPhoneE164(country.dialCode, parsed.rawValue).e164);

      if (!query) return;

      setSearching(true);
      setSearched(true);
      try {
        let users = await dbService.searchUsersByPhone(token, query);
        if (users.length === 0 && parsed.rawValue && parsed.rawValue !== query) {
          users = await dbService.searchUsersByPhone(token, parsed.rawValue);
        }
        if (users.length === 0 && parsed.userId) {
          const direct = await dbService.getUserById(token, parsed.userId);
          if (direct) users = [direct];
        }
        setSearchResults(users);
      } catch (err: unknown) {
        setActionError(err instanceof Error ? err.message : t.errors.generic);
      } finally {
        setSearching(false);
      }
    },
    [
      country.dialCode,
      currentUser.id,
      currentUser.phone,
      token,
      t.errors.generic,
      t.plusMenu.selfBarcodeNotice,
    ]
  );

  const handleSurQrScanned = useCallback(
    async (rawQrData: string) => {
      if (scanProcessingRef.current) return;
      scanProcessingRef.current = true;
      stopCamera();
      setActionError("");
      setScannedFriend(null);

      try {
        const parsed = parseSurQrPayload(rawQrData);
        if (!parsed.isSurQr) {
          setActionError(t.plusMenu.invalidSurBarcode);
          return;
        }

        if (
          (parsed.userId && parsed.userId === currentUser.id) ||
          (parsed.phone && parsed.phone === currentUser.phone)
        ) {
          setActionError(t.plusMenu.selfBarcodeNotice);
          return;
        }

        setSearching(true);
        let found: User | undefined = directoryUsers.find(
          (u) =>
            (parsed.userId && u.id === parsed.userId) ||
            (parsed.phone && u.phone === parsed.phone)
        );

        if (!found && parsed.userId) {
          const direct = await dbService.getUserById(token, parsed.userId);
          if (direct) found = direct;
        }

        if (!found) {
          const query = parsed.userId || parsed.phone || "";
          if (query) {
            const results = await dbService.searchUsersByPhone(token, query);
            found = results[0];
          }
        }

        if (!found) {
          setActionError(t.plusMenu.noUserFound);
          return;
        }

        const alreadyFriend = existingIds.has(found.id);
        if (!alreadyFriend) {
          await dbService.addContact(token, found.id);
          onRefreshContacts();
        }
        setScannedFriend({ user: found, alreadyFriend });
      } catch (err: unknown) {
        setActionError(err instanceof Error ? err.message : t.errors.generic);
      } finally {
        setSearching(false);
        scanProcessingRef.current = false;
      }
    },
    [
      stopCamera,
      currentUser.id,
      currentUser.phone,
      directoryUsers,
      token,
      existingIds,
      onRefreshContacts,
      t.plusMenu.invalidSurBarcode,
      t.plusMenu.selfBarcodeNotice,
      t.plusMenu.noUserFound,
      t.errors.generic,
    ]
  );

  // Start/stop camera QR scanning when Scan QR Code tab is active
  useEffect(() => {
    if (
      !open ||
      subView !== "scan_barcode" ||
      qrProgram !== "camera" ||
      scannedFriend
    ) {
      stopCamera();
      return;
    }

    let cancelled = false;
    setCameraError("");

    const startScanner = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(t.plusMenu.cameraUnavailable);
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraActive(true);

        scanIntervalRef.current = setInterval(() => {
          if (scanProcessingRef.current) return;
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (!video || !canvas || video.readyState < 2) return;
          const w = video.videoWidth || 320;
          const h = video.videoHeight || 240;
          if (w === 0 || h === 0) return;
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (!ctx) return;
          ctx.drawImage(video, 0, 0, w, h);
          const imageData = ctx.getImageData(0, 0, w, h);
          const decodeQr =
            typeof jsQR === "function"
              ? jsQR
              : (jsQR as unknown as { default?: typeof jsQR })?.default;
          const code = decodeQr
            ? decodeQr(imageData.data, w, h, {
                inversionAttempts: "attemptBoth",
              })
            : null;
          if (code?.data) {
            const payload = code.data.trim();
            setQrInput(payload.replace(/^sur:/i, "").split("|")[0].trim());
            void handleSurQrScanned(payload);
          }
        }, 200);
      } catch {
        if (!cancelled) {
          setCameraError(t.plusMenu.cameraUnavailable);
        }
      }
    };

    startScanner();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [
    open,
    subView,
    qrProgram,
    scannedFriend,
    scannerRetryKey,
    stopCamera,
    handleSurQrScanned,
    t.plusMenu.cameraUnavailable,
  ]);

  const hiddenIdsSet = useMemo(
    () => new Set(currentUser.preferences?.hiddenConversationIds || []),
    [currentUser.preferences?.hiddenConversationIds]
  );

  const deletedIdsSet = useMemo(
    () => new Set([...(currentUser.preferences?.deletedContactIds || []), ...removedIds]),
    [currentUser.preferences?.deletedContactIds, removedIds]
  );

  // Merge existing direct contacts + SUR users from directory (excluding hidden & deleted chats)
  const allSurUsers = useMemo(() => {
    const map = new Map<string, User>();
    const isExcluded = (id: string) =>
      hiddenIdsSet.has(id) ||
      deletedIdsSet.has(id) ||
      dbService.isContactDeleted(currentUser.id, id);
    for (const c of directContacts) {
      if (c?.user?.id && !isExcluded(c.user.id)) {
        map.set(c.user.id, {
          ...c.user,
          name: c.user.name || c.user.phone || "SUR User",
          phone: c.user.phone || "",
        });
      }
    }
    for (const u of directoryUsers) {
      if (u?.id && !isExcluded(u.id) && !map.has(u.id)) {
        map.set(u.id, {
          ...u,
          name: u.name || u.phone || "SUR User",
          phone: u.phone || "",
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      (a.name || "").localeCompare(b.name || "")
    );
  }, [directContacts, directoryUsers, hiddenIdsSet, deletedIdsSet, currentUser.id]);

  const filteredGroupMembers = useMemo(() => {
    const q = memberSearchQuery.trim().toLowerCase();
    if (!q) return allSurUsers;
    const digits = q.replace(/\D/g, "");
    return allSurUsers.filter(
      (u) =>
        (u.name || "").toLowerCase().includes(q) ||
        (u.id || "").toLowerCase().includes(q) ||
        (u.phone || "").toLowerCase().includes(q) ||
        (digits.length >= 2 && (u.phone || "").replace(/\D/g, "").includes(digits))
    );
  }, [allSurUsers, memberSearchQuery]);

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    holdStartPosRef.current = null;
  }, []);

  useEffect(() => {
    if (!open) {
      clearHoldTimer();
      return;
    }
    const cancelOnEnd = () => clearHoldTimer();
    window.addEventListener("pointerup", cancelOnEnd);
    window.addEventListener("touchend", cancelOnEnd, { passive: true });
    window.addEventListener("blur", cancelOnEnd);
    return () => {
      clearHoldTimer();
      window.removeEventListener("pointerup", cancelOnEnd);
      window.removeEventListener("touchend", cancelOnEnd);
      window.removeEventListener("blur", cancelOnEnd);
    };
  }, [open, clearHoldTimer]);

  if (!open) return null;

  const resetAndClose = () => {
    stopCamera();
    scanProcessingRef.current = false;
    setSubView("menu");
    setQrProgram("camera");
    setActionError("");
    setCameraError("");
    setPhoneQuery("");
    setSearchResults([]);
    setSearched(false);
    setScannedFriend(null);
    setGroupName("");
    setHasLiveGroupName(false);
    composingTextRef.current = "";
    if (groupNameInputRef.current) {
      groupNameInputRef.current.value = "";
    }
    setGroupPhoto("");
    setMemberSearchQuery("");
    setSelectedMemberIds([]);
    setQrInput("");
    setContextUser(null);
    setHideGuideUser(null);
    setDeleteConfirmUser(null);
    onClose();
  };

  const startUserLongPress = (clientX: number, clientY: number, user: User) => {
    const existing = holdStartPosRef.current;
    if (
      holdTimerRef.current &&
      existing &&
      existing.id === user.id &&
      Date.now() - existing.startedAt < 180
    ) {
      return;
    }
    clearHoldTimer();
    suppressClickUserRef.current = null;
    holdStartPosRef.current = {
      id: user.id,
      x: clientX,
      y: clientY,
      startedAt: Date.now(),
    };
    holdTimerRef.current = setTimeout(() => {
      holdTimerRef.current = null;
      holdStartPosRef.current = null;
      suppressClickUserRef.current = user.id;
      try {
        if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
          navigator.vibrate(35);
        }
      } catch {
        // Ignore unsupported vibration
      }
      setContextUser(user);
    }, LONG_PRESS_DURATION_MS);
  };

  const checkUserLongPressMove = (clientX: number, clientY: number) => {
    const start = holdStartPosRef.current;
    if (!start) return;
    if (Math.hypot(clientX - start.x, clientY - start.y) > 16) {
      clearHoldTimer();
    }
  };

  const handleToggleMuteUser = async (peerId: string) => {
    if (actionBusy) return;
    setActionBusy(true);
    try {
      const currentMuted = currentUser.preferences?.mutedConversationIds || [];
      const nextMuted = currentMuted.includes(peerId)
        ? currentMuted.filter((id) => id !== peerId)
        : [...currentMuted, peerId];
      const updated = await authService.updatePreferences(token, {
        mutedConversationIds: nextMuted,
      });
      onUserUpdated?.(updated);
      setContextUser(null);
    } catch {
      // Ignore transient preference error
    } finally {
      setActionBusy(false);
    }
  };


  const handleConfirmDeleteUserChat = async () => {
    if (!deleteConfirmUser || actionBusy) return;
    const targetId = deleteConfirmUser.id;
    setActionBusy(true);
    setRemovedIds((prev) => (prev.includes(targetId) ? prev : [...prev, targetId]));
    setDirectoryUsers((prev) => prev.filter((u) => u.id !== targetId));
    setDeleteConfirmUser(null);
    setContextUser(null);
    try {
      if (onDeleteChat) {
        await onDeleteChat(targetId, false);
      } else {
        await dbService.deleteContact(token, targetId);
        onRefreshContacts();
      }
    } catch {
      // Ignore transient delete error; local tombstone already removed it
    } finally {
      setActionBusy(false);
    }
  };

  const mutedIds = currentUser.preferences?.mutedConversationIds || [];
  const contextUserMuted = contextUser ? mutedIds.includes(contextUser.id) : false;

  const handleAddAndOpen = async (user: User) => {
    try {
      setRemovedIds((prev) => prev.filter((id) => id !== user.id));
      if (onOpenUser) {
        resetAndClose();
        onOpenUser(user);
        return;
      }
      if (!existingIds.has(user.id)) {
        await dbService.addContact(token, user.id);
        await Promise.resolve(onRefreshContacts());
      }
      resetAndClose();
      onSelectChat(user.id);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : t.errors.generic);
    }
  };

  const handlePickGroupPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setActionError("");
    try {
      const compressed = await compressGroupPhotoFile(file);
      setGroupPhoto(compressed);
    } catch {
      setActionError(t.profilePage.sections.customWallpaperError);
    }
  };

  const formatGroupError = (err: unknown): string => {
    if (!(err instanceof Error)) return t.errors.generic;
    const raw = (err.message || "").trim();
    if (raw.startsWith("{")) {
      try {
        const parsed = JSON.parse(raw) as { error?: string };
        if (typeof parsed.error === "string" && parsed.error.trim()) {
          return parsed.error.trim();
        }
      } catch {
        // Fallback below
      }
    }
    return raw || t.errors.generic;
  };

  const submitCreateGroup = async () => {
    const rawName =
      groupNameInputRef.current?.value || composingTextRef.current || groupName;
    const cleanName = rawName.trim();
    if (!cleanName || creatingGroupRef.current) return;
    creatingGroupRef.current = true;
    setCreatingGroup(true);
    setActionError("");
    try {
      (document.activeElement as HTMLElement | null)?.blur?.();
    } catch {
      // Ignore blur errors
    }
    try {
      const uniqueSelected = Array.from(
        new Set(selectedMemberIds.filter((id) => Boolean(id && id.trim())))
      );
      const memberCount = Math.max(1, new Set([currentUser.id, ...uniqueSelected]).size);
      const grp = await dbService.createGroup(
        token,
        cleanName,
        uniqueSelected,
        groupPhoto || undefined
      );
      if (onGroupCreated) {
        onGroupCreated({
          id: grp.id,
          name: grp.name,
          avatar: grp.avatar || groupPhoto || "",
          memberCount,
        });
      }
      onSelectChat(grp.id);
      resetAndClose();
      void Promise.resolve(onRefreshContacts());
    } catch (err: unknown) {
      setActionError(formatGroupError(err));
    } finally {
      creatingGroupRef.current = false;
      setCreatingGroup(false);
    }
  };

  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    void submitCreateGroup();
  };

  const toggleMember = (id: string) => {
    setSelectedMemberIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleQrImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setActionError("");
    const img = new Image();
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") return;
      img.onload = () => {
        const maxSide = 900;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const imageData = ctx.getImageData(0, 0, w, h);
        const decodeQr =
          typeof jsQR === "function"
            ? jsQR
            : (jsQR as unknown as { default?: typeof jsQR })?.default;
        const code = decodeQr
          ? decodeQr(imageData.data, w, h, {
              inversionAttempts: "attemptBoth",
            })
          : null;
        if (code?.data) {
          const payload = code.data.trim();
          setQrInput(payload.replace(/^sur:/i, "").split("|")[0].trim());
          void handleSurQrScanned(payload);
        } else {
          setActionError(t.plusMenu.invalidSurBarcode);
        }
      };
      img.onerror = () => {
        setActionError(t.plusMenu.invalidSurBarcode);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const handleCopyMyQrUserId = async () => {
    try {
      await navigator.clipboard.writeText(currentUser.id);
      setCopiedQr(true);
      setTimeout(() => setCopiedQr(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-white flex flex-col">
      {/* SUR Blue Sheet Header */}
      <header className="h-[58px] px-3 bg-[#167BE0] text-white flex items-center justify-between gap-2 shrink-0 pt-safe">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (subView !== "menu") {
                stopCamera();
                setSubView("menu");
                setActionError("");
                setSearched(false);
                setSearchResults([]);
              } else {
                resetAndClose();
              }
            }}
            aria-label={t.profilePage.sections.backLabel}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-white/15 transition-colors"
          >
            <ArrowLeft className="w-5 h-5 rtl:rotate-180" />
          </button>
          <h2 className="font-display font-bold text-lg">
            {subView === "new_contact"
              ? t.plusMenu.newContact
              : subView === "new_group"
                ? t.plusMenu.newGroup
                : subView === "scan_barcode"
                  ? t.plusMenu.scanBarcode
                  : t.plusMenu.title}
          </h2>
        </div>

        <button
          type="button"
          onClick={resetAndClose}
          aria-label={t.profilePage.sections.closeLabel}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-white/15 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </header>

      <div
        onScroll={clearHoldTimer}
        className={
          subView === "new_group"
            ? "flex-1 flex flex-col min-h-0"
            : "flex-1 overflow-y-auto sur-scroll pb-safe"
        }
      >
        {subView === "menu" && (
          <div>
            {/* 3 Primary + Actions: New Contact, New Group, Scan QR Code */}
            <div className="divide-y divide-slate-100 border-b border-slate-200/70">
              <button
                type="button"
                onClick={() => {
                  setActionError("");
                  setSearched(false);
                  setSearchResults([]);
                  setPhoneQuery("");
                  setSubView("new_contact");
                }}
                className="w-full min-h-[60px] px-4 py-3 flex items-center gap-3.5 text-start hover:bg-slate-50 active:bg-slate-100 transition-colors"
              >
                <span className="w-11 h-11 rounded-full bg-[#167BE0] text-white flex items-center justify-center shrink-0">
                  <UserPlus className="w-5 h-5" />
                </span>
                <span className="font-display font-semibold text-[15.5px] text-slate-900">
                  {t.plusMenu.newContact}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActionError("");
                  setMemberSearchQuery("");
                  setSubView("new_group");
                }}
                className="w-full min-h-[60px] px-4 py-3 flex items-center gap-3.5 text-start hover:bg-slate-50 active:bg-slate-100 transition-colors"
              >
                <span className="w-11 h-11 rounded-full bg-[#167BE0] text-white flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </span>
                <span className="font-display font-semibold text-[15.5px] text-slate-900">
                  {t.plusMenu.newGroup}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActionError("");
                  setSearched(false);
                  setSearchResults([]);
                  setScannedFriend(null);
                  setQrInput("");
                  setQrProgram("camera");
                  setSubView("scan_barcode");
                }}
                className="w-full min-h-[60px] px-4 py-3 flex items-center gap-3.5 text-start hover:bg-slate-50 active:bg-slate-100 transition-colors"
              >
                <span className="w-11 h-11 rounded-full bg-[#167BE0] text-white flex items-center justify-center shrink-0">
                  <QrCode className="w-5 h-5" />
                </span>
                <span className="font-display font-semibold text-[15.5px] text-slate-900">
                  {t.plusMenu.scanBarcode}
                </span>
              </button>
            </div>

            {/* Full SUR Contact Directory Below */}
            <div className="px-4 pt-4 pb-2">
              <h3 className="font-display font-semibold text-xs text-slate-500 tracking-wide">
                {t.plusMenu.allContacts} · {allSurUsers.length}
              </h3>
            </div>

            <div className="divide-y divide-slate-100">
              {allSurUsers.map((user) => {
                const isUserMuted = mutedIds.includes(user.id);
                return (
                  <button
                    key={user.id}
                    type="button"
                    onPointerDown={(e) => {
                      if (e.pointerType === "mouse" && e.button !== 0) return;
                      startUserLongPress(e.clientX, e.clientY, user);
                    }}
                    onTouchStart={(e) => {
                      if (e.touches.length !== 1) {
                        clearHoldTimer();
                        return;
                      }
                      startUserLongPress(e.touches[0].clientX, e.touches[0].clientY, user);
                    }}
                    onPointerMove={(e) => checkUserLongPressMove(e.clientX, e.clientY)}
                    onTouchMove={(e) => {
                      if (e.touches.length === 1) {
                        checkUserLongPressMove(e.touches[0].clientX, e.touches[0].clientY);
                      }
                    }}
                    onPointerUp={clearHoldTimer}
                    onTouchEnd={clearHoldTimer}
                    onContextMenu={(e) => e.preventDefault()}
                    onClick={() => {
                      if (suppressClickUserRef.current === user.id) {
                        suppressClickUserRef.current = null;
                        return;
                      }
                      void handleAddAndOpen(user);
                    }}
                    style={{
                      touchAction: "pan-y",
                      WebkitTouchCallout: "none",
                      WebkitUserSelect: "none",
                    }}
                    className="sur-long-press-item w-full min-h-[64px] px-4 py-2.5 flex items-center gap-3.5 text-start hover:bg-slate-50 active:bg-slate-100 transition-colors select-none"
                  >
                    <Avatar
                      name={user.name}
                      src={user.avatar}
                      size="md"
                      online={user.online}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-display font-semibold text-[15px] text-slate-900 truncate">
                          {user.name}
                        </span>
                        {isUserMuted && (
                          <BellOff
                            className="w-3.5 h-3.5 text-slate-400 shrink-0"
                            aria-label={t.chats.actionMute}
                          />
                        )}
                      </div>
                      <div className="text-xs text-slate-500 truncate mt-0.5 flex items-center gap-1.5">
                        <span className="tabular-nums shrink-0 ltr-isolate" dir="ltr">
                          {user.phone}
                        </span>
                        {user.status && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{user.status}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {subView === "new_contact" && (
          <div className="p-4 space-y-3.5 max-w-lg mx-auto">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runPhoneSearch(phoneQuery);
              }}
              className="space-y-3"
            >
              <div className="flex gap-2" dir="ltr">
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="min-h-[42px] px-2.5 rounded-xl bg-slate-100 border border-slate-200 flex items-center gap-1 shrink-0"
                >
                  <span>{country.flag}</span>
                  <span className="text-xs font-semibold text-slate-800 tabular-nums">
                    {country.dialCode}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>

                <input
                  type="text"
                  dir="ltr"
                  value={phoneQuery}
                  onChange={(e) => {
                    setPhoneQuery(e.target.value);
                    if (searched) {
                      setSearched(false);
                      setSearchResults([]);
                    }
                    if (actionError) setActionError("");
                  }}
                  placeholder={t.plusMenu.findByPhonePlaceholder}
                  autoFocus
                  className="flex-1 min-w-0 h-10.5 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 tabular-nums ltr-isolate focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#167BE0]/20"
                />

                <button
                  type="submit"
                  disabled={searching || !phoneQuery.trim()}
                  className="min-h-[42px] px-3.5 rounded-xl bg-[#167BE0] hover:bg-[#1268C4] text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>{searching ? t.plusMenu.searching : t.plusMenu.searchButton}</span>
                </button>
              </div>
            </form>

            {actionError && (
              <p className="text-xs font-medium text-rose-600 px-1">{actionError}</p>
            )}

            {searched && !searching && (
              <div className="space-y-2">
                {searchResults.length > 0 ? (
                  <>
                    <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-xs font-semibold flex items-center gap-1.5">
                      <Check className="w-4 h-4 shrink-0" />
                      <span>
                        {t.plusMenu.userFoundNotice} ({searchResults.length})
                      </span>
                    </div>
                    <div className="border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden bg-white">
                      {searchResults.map((user) => (
                        <div
                          key={user.id}
                          className="p-3 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar name={user.name} src={user.avatar} size="sm" />
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900 truncate">
                                {user.name}
                              </div>
                              <div
                                className="text-xs text-slate-500 tabular-nums ltr-isolate"
                                dir="ltr"
                              >
                                {user.phone}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleAddAndOpen(user)}
                            className="min-h-[36px] px-3.5 rounded-lg bg-[#167BE0] hover:bg-[#1268C4] text-white text-xs font-semibold shrink-0"
                          >
                            {existingIds.has(user.id) ? t.plusMenu.added : t.plusMenu.addFriend}
                          </button>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 text-sm text-slate-600 text-center font-medium">
                    {t.plusMenu.noUserFound}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {subView === "new_group" && (
          <form
            onSubmit={handleCreateGroup}
            className="flex-1 flex flex-col min-h-0 max-w-lg w-full mx-auto bg-white"
          >
            {/* Top fixed Group Photo + Group Name + small Member Search input */}
            <div className="shrink-0 px-4 pt-3.5 pb-2.5 border-b border-slate-100 space-y-2.5 bg-white">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => groupPhotoInputRef.current?.click()}
                      aria-label={groupPhoto ? t.plusMenu.changeGroupPhoto : t.plusMenu.addGroupPhoto}
                      className="w-[42px] h-[42px] rounded-full bg-blue-50 border-2 border-dashed border-[#167BE0]/45 hover:border-[#167BE0] overflow-hidden flex items-center justify-center text-[#167BE0] transition-colors relative"
                    >
                      {groupPhoto ? (
                        <img
                          src={groupPhoto}
                          alt={groupName || t.plusMenu.newGroup}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Camera className="w-4.5 h-4.5" />
                      )}
                    </button>
                    {groupPhoto ? (
                      <button
                        type="button"
                        onClick={() => setGroupPhoto("")}
                        aria-label={t.profilePage.sections.closeLabel}
                        className="absolute -top-1 -end-1 w-4.5 h-4.5 rounded-full bg-slate-800 text-white flex items-center justify-center shadow-xs"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    ) : (
                      <span className="pointer-events-none absolute -bottom-0.5 -end-0.5 w-4.5 h-4.5 rounded-full bg-[#167BE0] text-white flex items-center justify-center shadow-xs">
                        <ImagePlus className="w-2.5 h-2.5" />
                      </span>
                    )}
                    <input
                      ref={groupPhotoInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handlePickGroupPhoto}
                      className="hidden"
                    />
                  </div>

                  <input
                    ref={groupNameInputRef}
                    type="text"
                    defaultValue=""
                    onChange={() => syncLiveGroupName()}
                    onInput={() => syncLiveGroupName()}
                    onKeyUp={() => syncLiveGroupName()}
                    onCompositionStart={(e) => {
                      composingTextRef.current = e.data || "";
                      syncLiveGroupName(e.data || "");
                    }}
                    onCompositionUpdate={(e) => {
                      composingTextRef.current = e.data || "";
                      syncLiveGroupName(e.data || "");
                    }}
                    onCompositionEnd={(e) => {
                      composingTextRef.current = "";
                      syncLiveGroupName(e.currentTarget.value);
                    }}
                    placeholder={t.plusMenu.groupNamePlaceholder}
                    maxLength={60}
                    autoFocus
                    className="flex-1 min-w-0 h-[38px] px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#167BE0]/20"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => groupPhotoInputRef.current?.click()}
                  className="text-[11px] font-semibold text-[#167BE0] hover:underline ps-0.5 leading-tight"
                >
                  {groupPhoto ? t.plusMenu.changeGroupPhoto : t.plusMenu.addGroupPhoto}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={memberSearchQuery}
                    onChange={(e) => setMemberSearchQuery(e.target.value)}
                    placeholder={t.plusMenu.searchMembersPlaceholder}
                    className="w-full h-9 ps-8.5 pe-8 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#167BE0]/20"
                  />
                  {memberSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setMemberSearchQuery("")}
                      aria-label={t.plusMenu.clearSearchAria}
                      className="absolute end-1.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full hover:bg-slate-200/70 flex items-center justify-center text-slate-400"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <span className="text-xs font-semibold text-slate-500 shrink-0 tabular-nums">
                  {t.plusMenu.selectMembers} ({selectedMemberIds.length})
                </span>
              </div>
            </div>

            {/* Scrollable Member List */}
            <div className="flex-1 min-h-0 overflow-y-auto sur-scroll divide-y divide-slate-100">
              {filteredGroupMembers.length === 0 ? (
                <p className="p-6 text-xs text-slate-500 text-center">
                  {t.plusMenu.noMembersMatch}
                </p>
              ) : (
                filteredGroupMembers.map((user) => {
                  const selected = selectedMemberIds.includes(user.id);
                  return (
                    <button
                      key={user.id}
                      type="button"
                      onClick={() => toggleMember(user.id)}
                      className="w-full min-h-[54px] px-4 py-2 flex items-center justify-between gap-3 text-start hover:bg-slate-50"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar name={user.name} src={user.avatar} size="sm" />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {user.name}
                          </div>
                          <div
                            className="text-xs text-slate-500 tabular-nums ltr-isolate"
                            dir="ltr"
                          >
                            {user.phone}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${
                          selected
                            ? "bg-[#167BE0] border-[#167BE0] text-white"
                            : "border-slate-300"
                        }`}
                      >
                        {selected && <Check className="w-3.5 h-3.5" />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            {/* Pinned Bottom Create Bar (Always accessible even when keyboard is open) */}
            <div className="shrink-0 px-4 py-2.5 border-t border-slate-200/80 bg-white pb-safe space-y-1.5">
              {actionError && (
                <p className="text-xs text-rose-600 break-words leading-snug">{actionError}</p>
              )}
              <button
                type="button"
                disabled={creatingGroup || (!hasLiveGroupName && !groupName.trim())}
                onClick={() => void submitCreateGroup()}
                className="w-full min-h-[42px] rounded-xl bg-[#167BE0] hover:bg-[#1268C4] disabled:bg-slate-200 disabled:text-slate-400 text-white text-sm font-semibold transition-colors"
              >
                {creatingGroup
                  ? t.plusMenu.creatingGroup
                  : selectedMemberIds.length > 0
                    ? `${t.plusMenu.createGroup} (${selectedMemberIds.length})`
                    : t.plusMenu.createGroup}
              </button>
            </div>
          </form>
        )}

        {subView === "scan_barcode" && (
          <div className="p-4 max-w-md mx-auto space-y-4">
            {/* Two Programs Switcher: Scan QR Code vs My QR Code */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setActionError("");
                  setQrProgram("camera");
                }}
                className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  qrProgram === "camera"
                    ? "bg-white text-[#167BE0] shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Camera className="w-4 h-4" />
                <span>{t.plusMenu.scanCameraTab}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActionError("");
                  setQrProgram("my_code");
                }}
                className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  qrProgram === "my_code"
                    ? "bg-white text-[#167BE0] shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <QrCode className="w-4 h-4" />
                <span>{t.plusMenu.myBarcodeTab}</span>
              </button>
            </div>

            {/* Program 1: SUR QR Code Scanner + Connect by User ID */}
            {qrProgram === "camera" && (
              <div className="space-y-3.5">
                {scannedFriend ? (
                  <div className="p-5 rounded-3xl bg-[#F2F5FA] border border-blue-200/80 flex flex-col items-center text-center space-y-3">
                    <Avatar
                      name={scannedFriend.user.name}
                      src={scannedFriend.user.avatar}
                      size="lg"
                      online={scannedFriend.user.online}
                    />
                    <div>
                      <div className="font-display font-bold text-base text-slate-900">
                        {scannedFriend.user.name}
                      </div>
                      <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                        {t.plusMenu.userIdLabel}:{" "}
                        <span dir="ltr" className="ltr-isolate font-medium text-slate-700">
                          {scannedFriend.user.id}
                        </span>
                      </div>
                    </div>
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold">
                      <Check className="w-3.5 h-3.5" />
                      <span>
                        {scannedFriend.alreadyFriend
                          ? t.plusMenu.alreadyFriendNotice
                          : t.plusMenu.friendAddedSuccess}
                      </span>
                    </div>
                    <div className="w-full grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          const targetUser = scannedFriend.user;
                          setRemovedIds((prev) => prev.filter((id) => id !== targetUser.id));
                          resetAndClose();
                          if (onOpenUser) {
                            onOpenUser(targetUser);
                          } else {
                            onSelectChat(targetUser.id);
                          }
                        }}
                        className="min-h-[40px] px-3 rounded-xl bg-[#167BE0] hover:bg-[#1268C4] text-white text-xs font-semibold"
                      >
                        {t.plusMenu.openChat}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setScannedFriend(null);
                          setActionError("");
                          setQrInput("");
                          scanProcessingRef.current = false;
                          setScannerRetryKey((k) => k + 1);
                        }}
                        className="min-h-[40px] px-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold"
                      >
                        {t.plusMenu.scanAnother}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="relative rounded-2xl overflow-hidden bg-slate-900 aspect-square max-h-[260px] w-full flex items-center justify-center">
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className={`w-full h-full object-cover ${
                          cameraActive ? "opacity-100" : "opacity-0"
                        }`}
                      />
                      <canvas ref={canvasRef} className="hidden" />

                      {cameraActive && (
                        <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                          <div className="w-44 h-44 rounded-2xl border-2 border-white/85 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
                        </div>
                      )}

                      {!cameraActive && (
                        <div className="absolute inset-0 p-5 flex flex-col items-center justify-center text-center text-white/85 gap-2">
                          <QrCode className="w-10 h-10 text-blue-300" />
                          <p className="text-xs leading-relaxed">
                            {cameraError || t.plusMenu.cameraScanningHint}
                          </p>
                        </div>
                      )}
                    </div>

                    <p className="text-xs text-slate-500 text-center">
                      {t.plusMenu.cameraScanningHint}
                    </p>

                    <div className="flex items-center justify-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => qrFileInputRef.current?.click()}
                        className="min-h-[38px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold inline-flex items-center gap-2"
                      >
                        <ImagePlus className="w-4 h-4 text-[#167BE0]" />
                        <span>{t.plusMenu.uploadQrImage}</span>
                      </button>
                      {(actionError || cameraError) && !cameraActive && (
                        <button
                          type="button"
                          onClick={() => {
                            setActionError("");
                            scanProcessingRef.current = false;
                            setScannerRetryKey((k) => k + 1);
                          }}
                          className="min-h-[38px] px-4 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#167BE0] text-xs font-semibold"
                        >
                          {t.plusMenu.scanAnother}
                        </button>
                      )}
                      <input
                        ref={qrFileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleQrImageUpload}
                        className="hidden"
                      />
                    </div>
                  </>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runPhoneSearch(qrInput);
                  }}
                  className="w-full flex gap-2"
                >
                  <input
                    type="text"
                    dir="ltr"
                    value={qrInput}
                    onChange={(e) => {
                      setQrInput(e.target.value);
                      if (searched) {
                        setSearched(false);
                        setSearchResults([]);
                      }
                      if (actionError) setActionError("");
                    }}
                    placeholder={t.plusMenu.enterPhoneBarcode}
                    className="flex-1 min-w-0 h-10.5 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 tabular-nums ltr-isolate focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#167BE0]/20"
                  />
                  <button
                    type="submit"
                    disabled={searching || !qrInput.trim()}
                    className="min-h-[42px] px-4 rounded-xl bg-[#167BE0] hover:bg-[#1268C4] text-white text-xs font-semibold shrink-0 disabled:opacity-50"
                  >
                    {searching ? t.plusMenu.searching : t.plusMenu.findUser}
                  </button>
                </form>

                {actionError && (
                  <p className="text-xs font-medium text-rose-600 text-center">
                    {actionError}
                  </p>
                )}

                {searched && !searching && (
                  <div className="space-y-2">
                    {searchResults.length > 0 ? (
                      <>
                        <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-xs font-semibold flex items-center gap-1.5">
                          <Check className="w-4 h-4 shrink-0" />
                          <span>
                            {t.plusMenu.userFoundNotice} ({searchResults.length})
                          </span>
                        </div>
                        <div className="w-full border border-slate-200 rounded-2xl divide-y divide-slate-100 text-start bg-white">
                          {searchResults.map((user) => (
                            <div
                              key={user.id}
                              className="p-3 flex items-center justify-between gap-3"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <Avatar name={user.name} src={user.avatar} size="sm" />
                                <div className="min-w-0">
                                  <div className="text-sm font-semibold text-slate-900 truncate">
                                    {user.name}
                                  </div>
                                  <div className="text-xs text-slate-500 tabular-nums">
                                    {t.plusMenu.userIdLabel}:{" "}
                                    <span dir="ltr" className="ltr-isolate">
                                      {user.id}
                                    </span>
                                  </div>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => void handleAddAndOpen(user)}
                                className="min-h-[36px] px-3.5 rounded-lg bg-[#167BE0] hover:bg-[#1268C4] text-white text-xs font-semibold shrink-0"
                              >
                                {existingIds.has(user.id)
                                  ? t.plusMenu.added
                                  : t.plusMenu.addFriend}
                              </button>
                            </div>
                          ))}
                        </div>
                      </>
                    ) : (
                      <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 text-sm text-slate-600 text-center font-medium">
                        {t.plusMenu.noUserFound}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Program 2: My Own SUR QR Code (Strictly User ID only — NEVER shows phone number) */}
            {qrProgram === "my_code" && (
              <div className="p-5 rounded-3xl bg-[#F2F5FA] border border-slate-200/80 flex flex-col items-center text-center space-y-3.5">
                <div className="space-y-0.5">
                  <div className="text-base font-display font-bold text-slate-900">
                    {currentUser.name}
                  </div>
                  <div className="text-xs text-slate-500">{t.plusMenu.myBarcodeTitle}</div>
                </div>

                <div className="p-3 bg-white rounded-2xl shadow-xs">
                  {myQrDataUrl ? (
                    <img
                      src={myQrDataUrl}
                      alt={t.plusMenu.myBarcodeTitle}
                      className="w-48 h-48 block"
                    />
                  ) : (
                    <QrCode className="w-48 h-48 text-[#167BE0]" strokeWidth={1.5} />
                  )}
                </div>

                {/* Exact Profile User ID shown & isolated LTR — NEVER phone number */}
                <div className="px-3 py-1.5 rounded-xl bg-white border border-slate-200/80 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 max-w-full">
                  <span className="text-slate-500 shrink-0">{t.plusMenu.userIdLabel}:</span>
                  <span
                    dir="ltr"
                    className="text-[#167BE0] font-bold tabular-nums ltr-isolate truncate"
                  >
                    {currentUser.id}
                  </span>
                </div>

                <p className="text-xs text-slate-500 leading-relaxed max-w-xs">
                  {t.plusMenu.scanBarcodeHint}
                </p>

                <button
                  type="button"
                  onClick={handleCopyMyQrUserId}
                  className="min-h-[40px] px-4 rounded-xl bg-[#167BE0] hover:bg-[#1268C4] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  {copiedQr ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>{t.plusMenu.barcodeCopied}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>{t.plusMenu.copyBarcode}</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <CountryPickerModal
        open={pickerOpen}
        selectedDialCode={country.dialCode}
        selectedIso={country.iso}
        title={t.countryLabel}
        searchPlaceholder={t.searchCountryPlaceholder}
        closeLabel={t.profilePage.sections.closeLabel}
        onSelect={(c) => setCountry(c)}
        onClose={() => setPickerOpen(false)}
      />

      {/* 1-Second Long Press Contact Context Menu (Mute, Hide, Delete Chat) */}
      {contextUser && (
        <div
          className="fixed inset-0 z-[80] bg-black/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-4"
          onClick={() => {
            if (!actionBusy) setContextUser(null);
          }}
        >
          <div
            className="w-full max-w-[340px] bg-white rounded-3xl shadow-2xl border border-slate-200/80 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar name={contextUser.name} src={contextUser.avatar} size="sm" />
                <div className="min-w-0">
                  <div className="font-display font-bold text-sm text-slate-900 truncate">
                    {contextUser.name}
                  </div>
                  <div className="text-[11.5px] text-slate-500 tabular-nums ltr-isolate truncate" dir="ltr">
                    {contextUser.phone}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setContextUser(null)}
                aria-label={t.profilePage.sections.closeLabel}
                className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-2 divide-y divide-slate-100">
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void handleToggleMuteUser(contextUser.id)}
                className="w-full min-h-[52px] px-4 flex items-center gap-3 text-start text-sm font-semibold text-slate-800 hover:bg-slate-50 rounded-xl transition-colors"
              >
                {contextUserMuted ? (
                  <Bell className="w-5 h-5 text-[#167BE0] shrink-0" />
                ) : (
                  <BellOff className="w-5 h-5 text-slate-600 shrink-0" />
                )}
                <span>
                  {contextUserMuted ? t.chats.actionUnmute : t.chats.actionMute}
                </span>
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => {
                  const target = contextUser;
                  setContextUser(null);
                  setHideGuideUser(target);
                }}
                className="w-full min-h-[52px] px-4 flex items-center gap-3 text-start text-sm font-semibold text-slate-800 hover:bg-slate-50 rounded-xl transition-colors"
              >
                <EyeOff className="w-5 h-5 text-[#167BE0] shrink-0" />
                <span>{t.chats.actionHide}</span>
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => {
                  const target = contextUser;
                  setContextUser(null);
                  setDeleteConfirmUser(target);
                }}
                className="w-full min-h-[52px] px-4 flex items-center gap-3 text-start text-sm font-semibold text-rose-600 hover:bg-rose-50 rounded-xl transition-colors"
              >
                <Trash2 className="w-5 h-5 shrink-0" />
                <span>{t.chats.actionDeleteChat}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Second-Step Hide Rules + Hidden Lock Setup/Verification Modal */}
      {hideGuideUser && (
        <HideChatModal
          open={Boolean(hideGuideUser)}
          targetUser={hideGuideUser}
          token={token}
          currentUser={currentUser}
          language={language}
          onClose={() => setHideGuideUser(null)}
          onUserUpdated={(u) => onUserUpdated?.(u)}
        />
      )}

      {/* Delete Chat Confirmation Modal */}
      {deleteConfirmUser && (
        <div
          className="fixed inset-0 z-[85] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setDeleteConfirmUser(null)}
        >
          <div
            className="w-full max-w-[340px] bg-white rounded-3xl shadow-2xl border border-slate-200/80 p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <h3 className="font-display font-bold text-base text-slate-900">
                  {t.chats.deleteChatConfirmTitle}
                </h3>
                <p className="text-xs text-slate-500 truncate">
                  {deleteConfirmUser.name}
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {t.chats.deleteChatConfirmDesc}
            </p>
            <div className="flex gap-2.5">
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => setDeleteConfirmUser(null)}
                className="flex-1 min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 text-sm font-semibold text-slate-700 transition-colors"
              >
                {t.chats.cancel}
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void handleConfirmDeleteUserChat()}
                className="flex-1 min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 text-sm font-semibold text-white transition-colors"
              >
                {t.chats.deleteChatConfirmBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
