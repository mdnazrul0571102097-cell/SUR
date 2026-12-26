import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, Camera, Mic, ShieldCheck, Smartphone } from "lucide-react";
import type { LanguageCode } from "../types/chat";
import {
  areRequiredPermissionsSatisfied,
  checkAllAppPermissions,
  markLockscreenSetupAcknowledged,
  openAppPermissionsSettings,
  openLockscreenOverlaySettings,
  requestSingleOnboardingPermission,
  type AppPermissionStatus,
} from "../utils/notifications";

interface PermissionsSetupModalProps {
  open: boolean;
  language: LanguageCode;
  status: AppPermissionStatus;
  onStatusUpdated: (next: AppPermissionStatus) => void;
  onClose: () => void;
}

interface PermissionCopy {
  title: string;
  subtitle: string;
  allowAllBtn: string;
  items: {
    notification: { label: string; reason: string };
    microphone: { label: string; reason: string };
    camera: { label: string; reason: string };
    lockscreen: { label: string; reason: string };
  };
}

const COPY: Record<LanguageCode, PermissionCopy> = {
  en: {
    title: "Quick Permissions Setup",
    subtitle: "Allow these permissions once so calls ring reliably and start cleanly.",
    allowAllBtn: "Allow All Permissions",
    items: {
      notification: {
        label: "Notifications",
        reason: "So incoming calls and new messages arrive promptly even when closed.",
      },
      microphone: {
        label: "Microphone",
        reason: "So your voice works immediately when you answer or make calls.",
      },
      camera: {
        label: "Camera",
        reason: "So your video preview turns on right away on your very first video call.",
      },
      lockscreen: {
        label: "Show on Lock Screen & Display Over Apps",
        reason: "So the screen lights up and shows incoming calls over the lock screen.",
      },
    },
  },
  bn: {
    title: "দ্রুত পারমিশন সেটআপ",
    subtitle: "কল ও মেসেজ নির্বিঘ্নে পেতে নিচের অনুমতিগুলো একবার দিন।",
    allowAllBtn: "সব পারমিশন দিন",
    items: {
      notification: {
        label: "নোটিফিকেশন",
        reason: "অ্যাপ বন্ধ থাকলেও যেন কল ও নতুন মেসেজ সাথে সাথে পৌঁছায়।",
      },
      microphone: {
        label: "মাইক্রোফোন",
        reason: "কল ধরার বা করার সাথে সাথেই যেন আপনার কথা শোনা যায়।",
      },
      camera: {
        label: "ক্যামেরা",
        reason: "প্রথম ভিডিও কলেই যেন আপনার ক্যামেরা প্রিভিউ সাথে সাথে চালু হয়।",
      },
      lockscreen: {
        label: "লক স্ক্রিন ও ডিসপ্লের উপর দেখানো",
        reason: "ফোন লক থাকলেও যেন পর্দার আলো জ্বলে এবং লক স্ক্রিনে কল দেখায়।",
      },
    },
  },
  ar: {
    title: "إعداد الأذونات السريع",
    subtitle: "اسمح بهذه الأذونات مرة واحدة لضمان رنين المكالمات وبدئها بسلاسة.",
    allowAllBtn: "السماح بجميع الأذونات",
    items: {
      notification: {
        label: "الإشعارات",
        reason: "لوصول المكالمات والرسائل فوراً حتى عند إغلاق التطبيق.",
      },
      microphone: {
        label: "الميكروفون",
        reason: "لسماع صوتك فوراً عند الرد على المكالمات أو إجرائها.",
      },
      camera: {
        label: "الكاميرا",
        reason: "لتشغيل معاينة الفيديو مباشرة من أول مكالمة فيديو.",
      },
      lockscreen: {
        label: "الظهور على شاشة القفل وفوق التطبيقات",
        reason: "لإضاءة الشاشة وإظهار المكالمات الواردة فوق شاشة القفل.",
      },
    },
  },
  ur: {
    title: "فوری اجازتوں کا سیٹ اپ",
    subtitle: "کالز اور پیغامات بروقت ملنے کے لیے یہ اجازتیں ایک بار دے دیں۔",
    allowAllBtn: "تمام اجازتیں دیں",
    items: {
      notification: {
        label: "نوٹیفکیشنز",
        reason: "تاکہ ایپ بند ہونے پر بھی کال اور نئے پیغامات فوراً آئیں۔",
      },
      microphone: {
        label: "مائیکروفون",
        reason: "تاکہ کال اٹھاتے یا کرتے ہی آپ کی آواز فوراً جائے۔",
      },
      camera: {
        label: "کیمرہ",
        reason: "تاکہ پہلی ویڈیو کال پر ہی کیمرہ پریویو فوراً آن ہو۔",
      },
      lockscreen: {
        label: "لاک اسکرین اور ایپس کے اوپر دکھائیں",
        reason: "تاکہ اسکرین روشن ہو اور لاک اسکرین پر آنے والی کال نظر آئے۔",
      },
    },
  },
  hi: {
    title: "त्वरित अनुमति सेटअप",
    subtitle: "कॉल और संदेश सही से मिलने के लिए ये अनुमतियां एक बार दें।",
    allowAllBtn: "सभी अनुमतियां दें",
    items: {
      notification: {
        label: "नोटिफिकेशन",
        reason: "ताकि ऐप बंद होने पर भी कॉल और नए संदेश तुरंत आएं।",
      },
      microphone: {
        label: "माइक्रोफ़ोन",
        reason: "ताकि कॉल उठाने या करने पर आपकी आवाज़ तुरंत जाए।",
      },
      camera: {
        label: "कैमरा",
        reason: "ताकि पहली वीडियो कॉल में ही कैमरा प्रीव्यू तुरंत चालू हो जाए।",
      },
      lockscreen: {
        label: "लॉक स्क्रीन और ऐप्स के ऊपर दिखाएं",
        reason: "ताकि स्क्रीन जले और लॉक स्क्रीन पर आने वाली कॉल दिखे।",
      },
    },
  },
  es: {
    title: "Configuración rápida de permisos",
    subtitle: "Concede estos permisos una vez para que las llamadas suenen sin fallos.",
    allowAllBtn: "Permitir todos los permisos",
    items: {
      notification: {
        label: "Notificaciones",
        reason: "Para recibir llamadas y mensajes al instante incluso con la app cerrada.",
      },
      microphone: {
        label: "Micrófono",
        reason: "Para que tu voz funcione de inmediato al contestar o llamar.",
      },
      camera: {
        label: "Cámara",
        reason: "Para que la vista previa de video se active desde la primera videollamada.",
      },
      lockscreen: {
        label: "Mostrar en pantalla de bloqueo y sobre apps",
        reason: "Para que la pantalla se encienda y muestre llamadas sobre el bloqueo.",
      },
    },
  },
};

export function PermissionsSetupModal({
  open,
  language,
  status,
  onStatusUpdated,
  onClose,
}: PermissionsSetupModalProps) {
  const [busy, setBusy] = useState(false);
  const attemptedRuntimeRef = useRef<{
    notification?: boolean;
    microphone?: boolean;
    camera?: boolean;
  }>({});
  const waitingSettingsReturnRef = useRef<"lockscreen" | "runtime" | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handleReturnFromSettings = useCallback(async () => {
    const waiting = waitingSettingsReturnRef.current;
    if (!waiting) return;
    waitingSettingsReturnRef.current = null;

    if (waiting === "lockscreen") {
      markLockscreenSetupAcknowledged();
    }

    const syncCheck = async () => {
      const next = await checkAllAppPermissions();
      if (!mountedRef.current) return;
      onStatusUpdated(next);
      if (areRequiredPermissionsSatisfied(next)) {
        onClose();
      }
    };

    await syncCheck();
    setTimeout(() => {
      if (mountedRef.current) {
        void syncCheck();
      }
    }, 250);
  }, [onClose, onStatusUpdated]);

  useEffect(() => {
    if (!open) return;

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void handleReturnFromSettings();
      }
    };
    const onFocus = () => {
      void handleReturnFromSettings();
    };

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);

    let capHandle: { remove?: () => void } | null = null;
    try {
      const capApp = (
        window as unknown as {
          Capacitor?: {
            Plugins?: {
              App?: {
                addListener?: (
                  event: string,
                  cb: (state: { isActive: boolean }) => void
                ) => { remove?: () => void };
              };
            };
          };
        }
      )?.Capacitor?.Plugins?.App;
      if (capApp?.addListener) {
        capHandle = capApp.addListener("appStateChange", ({ isActive }) => {
          if (isActive) {
            void handleReturnFromSettings();
          }
        });
      }
    } catch {
      // Ignore on pure web
    }

    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
      try {
        capHandle?.remove?.();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, [open, handleReturnFromSettings]);

  if (!open || areRequiredPermissionsSatisfied(status)) return null;

  const copy = COPY[language] || COPY.en;
  const rows = [
    {
      key: "notification" as const,
      icon: Bell,
      granted: status.notification,
      ...copy.items.notification,
    },
    {
      key: "microphone" as const,
      icon: Mic,
      granted: status.microphone,
      ...copy.items.microphone,
    },
    {
      key: "camera" as const,
      icon: Camera,
      granted: status.camera,
      ...copy.items.camera,
    },
    {
      key: "lockscreen" as const,
      icon: Smartphone,
      granted: status.lockscreenGranted,
      ...copy.items.lockscreen,
    },
  ];

  const handleAllowAll = async () => {
    if (busy) return;
    setBusy(true);
    try {
      let latest = await checkAllAppPermissions();
      onStatusUpdated(latest);

      if (areRequiredPermissionsSatisfied(latest)) {
        onClose();
        return;
      }

      const sdkInt = typeof latest.sdkInt === "number" ? latest.sdkInt : 33;
      const runtimeOrder: Array<"notification" | "microphone" | "camera"> = [
        "notification",
        "microphone",
        "camera",
      ];

      let needSettingsForRuntime = false;
      for (const perm of runtimeOrder) {
        if (latest[perm]) continue;
        if (perm === "notification" && sdkInt < 33) {
          needSettingsForRuntime = true;
          continue;
        }
        if (attemptedRuntimeRef.current[perm]) {
          needSettingsForRuntime = true;
          continue;
        }
        attemptedRuntimeRef.current[perm] = true;
        latest = await requestSingleOnboardingPermission(perm);
        onStatusUpdated(latest);
      }

      if (!latest.notification || !latest.microphone || !latest.camera) {
        if (needSettingsForRuntime) {
          waitingSettingsReturnRef.current = "runtime";
          await openAppPermissionsSettings();
        }
        return;
      }

      if (areRequiredPermissionsSatisfied(latest)) {
        onClose();
        return;
      }

      waitingSettingsReturnRef.current = "lockscreen";
      const opened = await openLockscreenOverlaySettings();
      if (!opened) {
        waitingSettingsReturnRef.current = null;
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[145] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-4 bg-[#167BE0] text-white flex items-center gap-3.5 shrink-0">
          <div className="w-11 h-11 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6 text-white" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display font-bold text-[17px] leading-tight text-white">
              {copy.title}
            </h2>
            <p className="text-[12.5px] text-sky-100 leading-snug mt-0.5">
              {copy.subtitle}
            </p>
          </div>
        </div>

        <div className="px-4 py-4 space-y-3 overflow-y-auto">
          {rows.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.key}
                className="rounded-2xl border border-slate-200/90 bg-white px-3.5 py-3 flex items-center gap-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
              >
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                    item.granted
                      ? "bg-emerald-50 text-emerald-600"
                      : "bg-sky-50 text-[#167BE0]"
                  }`}
                >
                  <Icon className="w-5 h-5" strokeWidth={2} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[14.5px] font-bold text-slate-900 leading-snug">
                    {item.label}
                  </div>
                  <p className="text-[12.5px] text-slate-600 leading-snug mt-0.5">
                    {item.reason}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        <div className="px-4 pt-2 pb-4 border-t border-slate-100 bg-white shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleAllowAll()}
            className="w-full rounded-2xl bg-[#167BE0] hover:bg-[#1269C2] active:scale-[0.99] disabled:opacity-60 text-white text-[14.5px] font-semibold py-3.5 shadow-sm transition"
          >
            {copy.allowAllBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
