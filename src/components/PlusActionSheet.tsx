import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import jsQR from "jsqr";
import {
  ArrowLeft,
  Camera,
  Check,
  ChevronDown,
  Copy,
  ImagePlus,
  QrCode,
  Search,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { COUNTRY_CODES, formatPhoneE164 } from "../utils/phone";
import { TRANSLATIONS } from "../i18n/translations";
import { dbService } from "../services/dbService";
import { Avatar } from "./Avatar";
import { CountryPickerModal } from "./CountryPickerModal";
import { useBackHandler } from "../utils/backNavigation";
import type { ContactItem, CountryOption, LanguageCode, User } from "../types/chat";

interface PlusActionSheetProps {
  open: boolean;
  token: string;
  currentUser: User;
  contacts: ContactItem[];
  language: LanguageCode;
  onClose: () => void;
  onRefreshContacts: () => void;
  onSelectChat: (peerId: string) => void;
}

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
}: PlusActionSheetProps) {
  const t = TRANSLATIONS[language];
  const [subView, setSubView] = useState<SubView>("menu");
  const [directoryUsers, setDirectoryUsers] = useState<User[]>([]);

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
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [creatingGroup, setCreatingGroup] = useState(false);

  // Barcode 2-program state (SUR ID Camera Scanner + My SUR Barcode)
  const [barcodeProgram, setBarcodeProgram] = useState<BarcodeProgram>("camera");
  const [myQrDataUrl, setMyQrDataUrl] = useState("");
  const [copiedQr, setCopiedQr] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState("");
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
  const qrFileInputRef = useRef<HTMLInputElement | null>(null);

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

  // Load full SUR directory when Plus menu opens
  useEffect(() => {
    if (!open) {
      stopCamera();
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

  // Generate scannable QR code containing current user's SUR ID and phone
  useEffect(() => {
    if (!open || subView !== "scan_barcode") return;
    let active = true;
    QRCode.toDataURL(`SUR:${currentUser.id}|${currentUser.phone}`, {
      width: 240,
      margin: 2,
      color: { dark: "#0066D6", light: "#FFFFFF" },
    })
      .then((url) => {
        if (active) setMyQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, subView, currentUser.id, currentUser.phone]);

  const directContacts = useMemo(
    () => contacts.filter((c) => !c.isGroup),
    [contacts]
  );

  const existingIds = useMemo(
    () => new Set(directContacts.map((c) => c.user.id)),
    [directContacts]
  );

  const parseSurBarcode = (raw: string): {
    isSurBarcode: boolean;
    userId?: string;
    phone?: string;
    rawValue: string;
  } => {
    const trimmed = raw.trim();
    const isSur = /^sur:/i.test(trimmed);
    const body = isSur ? trimmed.slice(4).trim() : trimmed;
    const parts = body.split("|").map((p) => p.trim()).filter(Boolean);

    let userId: string | undefined;
    let phone: string | undefined;
    for (const part of parts) {
      if (/^(usr_|user_)[a-zA-Z0-9_-]{3,}$/i.test(part)) {
        userId = part;
      } else if (/^\+?[0-9\s-]{6,20}$/.test(part)) {
        phone = part.startsWith("+")
          ? "+" + part.replace(/\D/g, "")
          : formatPhoneE164(country.dialCode, part).e164;
      }
    }
    return {
      isSurBarcode: isSur && Boolean(userId || phone),
      userId,
      phone,
      rawValue: body,
    };
  };

  const runPhoneSearch = useCallback(
    async (rawInput: string) => {
      setActionError("");
      setScannedFriend(null);
      const parsed = parseSurBarcode(rawInput);
      const query =
        parsed.userId ||
        parsed.phone ||
        (parsed.rawValue.startsWith("+")
          ? "+" + parsed.rawValue.replace(/\D/g, "")
          : formatPhoneE164(country.dialCode, parsed.rawValue).e164);

      if (!query) return;

      setSearching(true);
      setSearched(true);
      try {
        const users = await dbService.searchUsersByPhone(token, query);
        setSearchResults(users);
      } catch (err: unknown) {
        setActionError(err instanceof Error ? err.message : t.errors.generic);
      } finally {
        setSearching(false);
      }
    },
    [country.dialCode, token, t.errors.generic]
  );

  const handleSurBarcodeScanned = useCallback(
    async (rawQrData: string) => {
      stopCamera();
      setActionError("");
      setScannedFriend(null);

      const parsed = parseSurBarcode(rawQrData);
      if (!parsed.isSurBarcode) {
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
      try {
        let found: User | undefined = directoryUsers.find(
          (u) =>
            (parsed.userId && u.id === parsed.userId) ||
            (parsed.phone && u.phone === parsed.phone)
        );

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

  // Start/stop camera QR scanning strictly for SUR ID barcodes when Camera tab is active
  useEffect(() => {
    if (
      !open ||
      subView !== "scan_barcode" ||
      barcodeProgram !== "camera" ||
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
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (!video || !canvas || video.readyState < 2) return;
          const w = video.videoWidth || 320;
          const h = video.videoHeight || 240;
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (!ctx) return;
          ctx.drawImage(video, 0, 0, w, h);
          const imageData = ctx.getImageData(0, 0, w, h);
          const code = jsQR(imageData.data, w, h);
          if (code?.data) {
            const payload = code.data.trim();
            setBarcodeInput(payload);
            handleSurBarcodeScanned(payload);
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
    barcodeProgram,
    scannedFriend,
    scannerRetryKey,
    stopCamera,
    handleSurBarcodeScanned,
    t.plusMenu.cameraUnavailable,
  ]);

  // Merge existing direct contacts + all SUR users from directory so every SUR ID is listed
  const allSurUsers = useMemo(() => {
    const map = new Map<string, User>();
    for (const c of directContacts) {
      map.set(c.user.id, c.user);
    }
    for (const u of directoryUsers) {
      if (!map.has(u.id)) {
        map.set(u.id, u);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [directContacts, directoryUsers]);

  if (!open) return null;

  const resetAndClose = () => {
    stopCamera();
    setSubView("menu");
    setBarcodeProgram("camera");
    setActionError("");
    setCameraError("");
    setPhoneQuery("");
    setSearchResults([]);
    setSearched(false);
    setScannedFriend(null);
    setGroupName("");
    setSelectedMemberIds([]);
    setBarcodeInput("");
    onClose();
  };

  const handleAddAndOpen = async (userId: string) => {
    try {
      if (!existingIds.has(userId)) {
        await dbService.addContact(token, userId);
        onRefreshContacts();
      }
      resetAndClose();
      onSelectChat(userId);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : t.errors.generic);
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) return;
    setCreatingGroup(true);
    setActionError("");
    try {
      const grp = await dbService.createGroup(token, groupName.trim(), selectedMemberIds);
      onRefreshContacts();
      resetAndClose();
      onSelectChat(grp.id);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : t.errors.generic);
    } finally {
      setCreatingGroup(false);
    }
  };

  const toggleMember = (id: string) => {
    setSelectedMemberIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleQrImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setActionError("");
    const img = new Image();
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") return;
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, canvas.width, canvas.height);
        if (code?.data) {
          const payload = code.data.trim();
          setBarcodeInput(payload);
          handleSurBarcodeScanned(payload);
        } else {
          setActionError(t.plusMenu.invalidSurBarcode);
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const handleCopyMyBarcode = async () => {
    try {
      await navigator.clipboard.writeText(`SUR:${currentUser.id}|${currentUser.phone}`);
      setCopiedQr(true);
      setTimeout(() => setCopiedQr(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-white flex flex-col">
      {/* SUR Blue Sheet Header */}
      <header className="h-[58px] px-3 bg-[#0066D6] text-white flex items-center justify-between gap-2 shrink-0 pt-safe">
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
            aria-label="Back"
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
          aria-label="Close"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-white/15 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto sur-scroll pb-safe">
        {subView === "menu" && (
          <div>
            {/* 3 Primary + Actions: New Contact, New Group, Scan Barcode */}
            <div className="divide-y divide-slate-100 border-b border-slate-200/70">
              <button
                type="button"
                onClick={() => {
                  setActionError("");
                  setSearched(false);
                  setSearchResults([]);
                  setSubView("new_contact");
                }}
                className="w-full min-h-[60px] px-4 py-3 flex items-center gap-3.5 text-start hover:bg-slate-50 active:bg-slate-100 transition-colors"
              >
                <span className="w-11 h-11 rounded-full bg-[#0066D6] text-white flex items-center justify-center shrink-0">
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
                  setSubView("new_group");
                }}
                className="w-full min-h-[60px] px-4 py-3 flex items-center gap-3.5 text-start hover:bg-slate-50 active:bg-slate-100 transition-colors"
              >
                <span className="w-11 h-11 rounded-full bg-[#0066D6] text-white flex items-center justify-center shrink-0">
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
                  setBarcodeProgram("camera");
                  setSubView("scan_barcode");
                }}
                className="w-full min-h-[60px] px-4 py-3 flex items-center gap-3.5 text-start hover:bg-slate-50 active:bg-slate-100 transition-colors"
              >
                <span className="w-11 h-11 rounded-full bg-[#0066D6] text-white flex items-center justify-center shrink-0">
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
              {allSurUsers.map((user) => (
                <button
                  key={user.id}
                  type="button"
                  onClick={() => handleAddAndOpen(user.id)}
                  className="w-full min-h-[64px] px-4 py-2.5 flex items-center gap-3.5 text-start hover:bg-slate-50 active:bg-slate-100 transition-colors"
                >
                  <Avatar
                    name={user.name}
                    src={user.avatar}
                    size="md"
                    online={user.online}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="font-display font-semibold text-[15px] text-slate-900 truncate">
                      {user.name}
                    </div>
                    <div className="text-xs text-slate-500 truncate mt-0.5 flex items-center gap-1.5">
                      <span className="tabular-nums shrink-0" dir="ltr">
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
              ))}
            </div>
          </div>
        )}

        {subView === "new_contact" && (
          <div className="p-4 space-y-4 max-w-lg mx-auto">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runPhoneSearch(phoneQuery);
              }}
              className="space-y-3"
            >
              <div className="flex gap-2" dir="ltr">
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="min-h-[44px] px-3 rounded-xl bg-slate-100 border border-slate-200 flex items-center gap-1 shrink-0"
                >
                  <span>{country.flag}</span>
                  <span className="text-xs font-semibold text-slate-800 tabular-nums">
                    {country.dialCode}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>

                <input
                  type="tel"
                  value={phoneQuery}
                  onChange={(e) => setPhoneQuery(e.target.value)}
                  placeholder={t.plusMenu.findByPhonePlaceholder}
                  autoFocus
                  className="flex-1 min-w-0 h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0066D6]/20"
                />

                <button
                  type="submit"
                  disabled={searching || !phoneQuery.trim()}
                  className="min-h-[44px] px-4 rounded-xl bg-[#0066D6] text-white text-sm font-semibold flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                >
                  <Search className="w-4 h-4" />
                  <span>{searching ? t.plusMenu.searching : t.plusMenu.searchButton}</span>
                </button>
              </div>
            </form>

            {actionError && <p className="text-xs text-rose-600">{actionError}</p>}

            {searched && !searching && (
              <div className="border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
                {searchResults.length === 0 ? (
                  <p className="p-4 text-sm text-slate-500 text-center">
                    {t.plusMenu.noUserFound}
                  </p>
                ) : (
                  searchResults.map((user) => (
                    <div
                      key={user.id}
                      className="p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar name={user.name} src={user.avatar} size="sm" />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {user.name}
                          </div>
                          <div className="text-xs text-slate-500 tabular-nums" dir="ltr">
                            {user.phone}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAddAndOpen(user.id)}
                        className="min-h-[38px] px-3.5 rounded-lg bg-[#0066D6] text-white text-xs font-semibold shrink-0"
                      >
                        {existingIds.has(user.id) ? t.plusMenu.added : t.plusMenu.addFriend}
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        {subView === "new_group" && (
          <form onSubmit={handleCreateGroup} className="p-4 space-y-4 max-w-lg mx-auto">
            <input
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder={t.plusMenu.groupNamePlaceholder}
              maxLength={60}
              autoFocus
              className="w-full h-11 px-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0066D6]/20"
            />

            <div className="text-xs font-semibold text-slate-500">
              {t.plusMenu.selectMembers} ({selectedMemberIds.length})
            </div>

            <div className="border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
              {allSurUsers.map((user) => {
                const selected = selectedMemberIds.includes(user.id);
                return (
                  <button
                    key={user.id}
                    type="button"
                    onClick={() => toggleMember(user.id)}
                    className="w-full min-h-[58px] px-3.5 py-2 flex items-center justify-between gap-3 text-start hover:bg-slate-50"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar name={user.name} src={user.avatar} size="sm" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {user.name}
                        </div>
                        <div className="text-xs text-slate-500 tabular-nums" dir="ltr">
                          {user.phone}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${
                        selected
                          ? "bg-[#0066D6] border-[#0066D6] text-white"
                          : "border-slate-300"
                      }`}
                    >
                      {selected && <Check className="w-3.5 h-3.5" />}
                    </span>
                  </button>
                );
              })}
            </div>

            {actionError && <p className="text-xs text-rose-600">{actionError}</p>}

            <button
              type="submit"
              disabled={creatingGroup || !groupName.trim()}
              className="w-full min-h-[46px] rounded-xl bg-[#0066D6] hover:bg-[#0055B8] disabled:opacity-50 text-white text-sm font-semibold"
            >
              {creatingGroup ? t.plusMenu.creatingGroup : t.plusMenu.createGroup}
            </button>
          </form>
        )}

        {subView === "scan_barcode" && (
          <div className="p-4 max-w-md mx-auto space-y-4">
            {/* Two Programs Switcher: Camera Scanner vs My Barcode */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setActionError("");
                  setBarcodeProgram("camera");
                }}
                className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  barcodeProgram === "camera"
                    ? "bg-white text-[#0066D6] shadow-xs"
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
                  setBarcodeProgram("my_code");
                }}
                className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  barcodeProgram === "my_code"
                    ? "bg-white text-[#0066D6] shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <QrCode className="w-4 h-4" />
                <span>{t.plusMenu.myBarcodeTab}</span>
              </button>
            </div>

            {/* Program 1: SUR ID Barcode Camera Scanner (strictly for adding SUR friends) */}
            {barcodeProgram === "camera" && (
              <div className="space-y-4">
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
                        {scannedFriend.user.id} ·{" "}
                        <span dir="ltr">{scannedFriend.user.phone}</span>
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
                          const uid = scannedFriend.user.id;
                          resetAndClose();
                          onSelectChat(uid);
                        }}
                        className="min-h-[42px] px-3 rounded-xl bg-[#0066D6] hover:bg-[#0055B8] text-white text-xs font-semibold"
                      >
                        {t.plusMenu.openChat}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setScannedFriend(null);
                          setActionError("");
                          setBarcodeInput("");
                          setScannerRetryKey((k) => k + 1);
                        }}
                        className="min-h-[42px] px-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold"
                      >
                        {t.plusMenu.scanAnother}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="relative rounded-2xl overflow-hidden bg-slate-900 aspect-square max-h-[280px] w-full flex items-center justify-center">
                      <video
                        ref={videoRef}
                        playsInline
                        muted
                        className={`w-full h-full object-cover ${
                          cameraActive ? "opacity-100" : "opacity-0"
                        }`}
                      />
                      <canvas ref={canvasRef} className="hidden" />

                      {cameraActive && (
                        <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                          <div className="w-48 h-48 rounded-2xl border-2 border-white/85 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
                        </div>
                      )}

                      {!cameraActive && (
                        <div className="absolute inset-0 p-6 flex flex-col items-center justify-center text-center text-white/85 gap-2">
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
                        className="min-h-[40px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold inline-flex items-center gap-2"
                      >
                        <ImagePlus className="w-4 h-4 text-[#0066D6]" />
                        <span>{t.plusMenu.uploadQrImage}</span>
                      </button>
                      {actionError && !cameraActive && (
                        <button
                          type="button"
                          onClick={() => {
                            setActionError("");
                            setScannerRetryKey((k) => k + 1);
                          }}
                          className="min-h-[40px] px-4 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#0066D6] text-xs font-semibold"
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
                    runPhoneSearch(barcodeInput);
                  }}
                  className="w-full flex gap-2"
                  dir="ltr"
                >
                  <input
                    type="text"
                    value={barcodeInput}
                    onChange={(e) => setBarcodeInput(e.target.value)}
                    placeholder={t.plusMenu.enterPhoneBarcode}
                    className="flex-1 min-w-0 h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0066D6]/20"
                  />
                  <button
                    type="submit"
                    disabled={searching || !barcodeInput.trim()}
                    className="min-h-[44px] px-4 rounded-xl bg-[#0066D6] text-white text-sm font-semibold shrink-0 disabled:opacity-50"
                  >
                    {t.plusMenu.findUser}
                  </button>
                </form>

                {actionError && <p className="text-xs text-rose-600 text-center">{actionError}</p>}

                {searched && !searching && (
                  <div className="w-full border border-slate-200 rounded-2xl divide-y divide-slate-100 text-start">
                    {searchResults.length === 0 ? (
                      <p className="p-4 text-sm text-slate-500 text-center">
                        {t.plusMenu.noUserFound}
                      </p>
                    ) : (
                      searchResults.map((user) => (
                        <div
                          key={user.id}
                          className="p-3.5 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar name={user.name} src={user.avatar} size="sm" />
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900 truncate">
                                {user.name}
                              </div>
                              <div className="text-xs text-slate-500 tabular-nums" dir="ltr">
                                {user.phone}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleAddAndOpen(user.id)}
                            className="min-h-[38px] px-3.5 rounded-lg bg-[#0066D6] text-white text-xs font-semibold shrink-0"
                          >
                            {existingIds.has(user.id) ? t.plusMenu.added : t.plusMenu.addFriend}
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Program 2: My Own SUR Barcode */}
            {barcodeProgram === "my_code" && (
              <div className="p-5 rounded-3xl bg-[#F2F5FA] border border-slate-200/80 flex flex-col items-center text-center space-y-4">
                <div className="space-y-0.5">
                  <div className="text-base font-display font-bold text-slate-900">
                    {currentUser.name}
                  </div>
                  <div className="text-xs text-slate-500">
                    {t.plusMenu.myBarcodeTitle}
                  </div>
                </div>

                <div className="p-3 bg-white rounded-2xl shadow-xs">
                  {myQrDataUrl ? (
                    <img
                      src={myQrDataUrl}
                      alt="My SUR QR Barcode"
                      className="w-48 h-48 block"
                    />
                  ) : (
                    <QrCode className="w-48 h-48 text-[#0066D6]" strokeWidth={1.5} />
                  )}
                </div>

                <div className="text-sm font-semibold text-[#0066D6] tabular-nums" dir="ltr">
                  {currentUser.phone}
                </div>

                <p className="text-xs text-slate-500 leading-relaxed max-w-xs">
                  {t.plusMenu.scanBarcodeHint}
                </p>

                <button
                  type="button"
                  onClick={handleCopyMyBarcode}
                  className="min-h-[40px] px-4 rounded-xl bg-[#0066D6] hover:bg-[#0055B8] text-white text-xs font-semibold inline-flex items-center gap-1.5"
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
        onSelect={(c) => setCountry(c)}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
}
