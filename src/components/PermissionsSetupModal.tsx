import { useState } from "react";
import { Bell, Camera, Check, Mic, ShieldCheck, Smartphone, X } from "lucide-react";
import type { LanguageCode } from "../types/chat";
import {
  openAppPermissionsSettings,
  openLockscreenOverlaySettings,
  requestOnboardingRuntimePermissions,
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
  allowAll: string;
  allowBtn: string;
  openSettingsBtn: string;
  allowedBadge: string;
  laterBtn: string;
  lockscreenNote: string;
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
    allowAll: "Allow All Permissions",
    allowBtn: "Allow",
    openSettingsBtn: "Settings",
    allowedBadge: "Allowed",
    laterBtn: "Later",
    lockscreenNote: "On the next screen, enable SUR for Lock screen / Display over other apps, then press Back.",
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
    title: "জরুরি অনুমতি সেটআপ",
    subtitle: "একবার অনুমতিগুলো চালু করে রাখলে কল ও মেসেজ প্রথম থেকেই ঝামেলা ছাড়া চলবে।",
    allowAll: "সব অনুমতি দিন",
    allowBtn: "অনুমতি দিন",
    openSettingsBtn: "সেটিংস",
    allowedBadge: "চালু আছে",
    laterBtn: "পরে",
    lockscreenNote: "পরের পর্দায় SUR-এর জন্য লক স্ক্রিন / Display over other apps চালু করে Back চাপুন।",
    items: {
      notification: {
        label: "নোটিফিকেশন",
        reason: "ফোন লক বা অ্যাপ বন্ধ থাকলেও যেন কল ও মেসেজ দ্রুত পৌঁছায়।",
      },
      microphone: {
        label: "মাইক্রোফোন",
        reason: "কল ধরার বা করার সাথে সাথেই যেন আপনার কথা শোনা যায়।",
      },
      camera: {
        label: "ক্যামেরা",
        reason: "প্রথম ভিডিও কলেই যেন আপনার ক্যামেরা সাথে সাথে চালু হয়।",
      },
      lockscreen: {
        label: "লক পর্দায় ও অ্যাপের উপর কল দেখানো",
        reason: "যেন প্রথম কল আসলেই ফোনের আলো জ্বলে ওঠে এবং লক পর্দায় কল দেখায়।",
      },
    },
  },
  ar: {
    title: "إعداد الأذونات السريع",
    subtitle: "اسمح بهذه الأذونات مرة واحدة لضمان رنين المكالمات وتشغيل الفيديو والصوت فوراً.",
    allowAll: "السماح للكل",
    allowBtn: "سماح",
    openSettingsBtn: "الإعدادات",
    allowedBadge: "مسموح",
    laterBtn: "لاحقاً",
    lockscreenNote: "في الشاشة التالية، فعّل العرض على شاشة القفل / فوق التطبيقات لـ SUR ثم ارجع.",
    items: {
      notification: {
        label: "الإشعارات",
        reason: "لوصول المكالمات والرسائل فوراً حتى عند قفل الهاتف.",
      },
      microphone: {
        label: "الميكروفون",
        reason: "لسماع صوتك فوراً عند بدء المكالمات الصوتية أو المرئية.",
      },
      camera: {
        label: "الكاميرا",
        reason: "لتشغيل الكاميرا مباشرة من أول مكالمة فيديو.",
      },
      lockscreen: {
        label: "الظهور على شاشة القفل وفوق التطبيقات",
        reason: "لإضاءة الشاشة وإظهار المكالمة الواردة فوق شاشة القفل.",
      },
    },
  },
  ur: {
    title: "فوری اجازتوں کا سیٹ اپ",
    subtitle: "کالز اور ویڈیو فوری شروع کرنے کے لیے یہ اجازتیں ایک بار آن کر دیں۔",
    allowAll: "سب کی اجازت دیں",
    allowBtn: "اجازت دیں",
    openSettingsBtn: "سیٹنگز",
    allowedBadge: "اجازت ہے",
    laterBtn: "بعد میں",
    lockscreenNote: "اگلی اسکرین پر SUR کے لیے لاک اسکرین / Display over other apps آن کر کے واپس آئیں۔",
    items: {
      notification: {
        label: "نوٹیفکیشنز",
        reason: "تاکہ فون لاک ہونے پر بھی کال اور پیغام فوری مل سکیں۔",
      },
      microphone: {
        label: "مائیکروفون",
        reason: "تاکہ کال اٹھاتے ہی آپ کی آواز فوراً جائے۔",
      },
      camera: {
        label: "کیمرہ",
        reason: "تاکہ پہلی ویڈیو کال پر ہی کیمرہ فوراً آن ہو۔",
      },
      lockscreen: {
        label: "لاک اسکرین اور اوورلے کی اجازت",
        reason: "تاکہ پہلی کال پر اسکرین روشن ہو اور لاک اسکرین پر کال نظر آئے۔",
      },
    },
  },
  hi: {
    title: "जरूरी अनुमतियां सेटअप",
    subtitle: "कॉल और वीडियो तुरंत शुरू होने के लिए इन अनुमतियों को एक बार चालू करें।",
    allowAll: "सभी अनुमतियां दें",
    allowBtn: "अनुमति दें",
    openSettingsBtn: "सेटिंग्स",
    allowedBadge: "अनुमति है",
    laterBtn: "बाद में",
    lockscreenNote: "अगली स्क्रीन पर SUR के लिए Lock screen / Display over other apps चालू करके वापस आएं।",
    items: {
      notification: {
        label: "नोटिफिकेशन",
        reason: "ताकि फोन लॉक या बंद होने पर भी कॉल और मैसेज तुरंत मिलें।",
      },
      microphone: {
        label: "माइक्रोफ़ोन",
        reason: "ताकि कॉल उठाते ही आपकी आवाज़ तुरंत सुनाई दे।",
      },
      camera: {
        label: "कैमरा",
        reason: "ताकि पहली वीडियो कॉल में ही कैमरा तुरंत चालू हो जाए।",
      },
      lockscreen: {
        label: "लॉक स्क्रीन और ओवरले अनुमति",
        reason: "ताकि पहली कॉल आने पर स्क्रीन जले और लॉक स्क्रीन पर कॉल दिखे।",
      },
    },
  },
  es: {
    title: "Configuración de permisos",
    subtitle: "Activa estos permisos una sola vez para que tus llamadas funcionen al instante.",
    allowAll: "Permitir todo",
    allowBtn: "Permitir",
    openSettingsBtn: "Ajustes",
    allowedBadge: "Permitido",
    laterBtn: "Más tarde",
    lockscreenNote: "En la siguiente pantalla activa Mostrar sobre otras apps / pantalla de bloqueo para SUR y vuelve atrás.",
    items: {
      notification: {
        label: "Notificaciones",
        reason: "Para recibir llamadas y mensajes al instante incluso con el teléfono bloqueado.",
      },
      microphone: {
        label: "Micrófono",
        reason: "Para que tu voz se escuche desde el primer segundo de cada llamada.",
      },
      camera: {
        label: "Cámara",
        reason: "Para que la vista de cámara encienda en tu primera videollamada.",
      },
      lockscreen: {
        label: "Mostrar en pantalla bloqueada",
        reason: "Para que la pantalla se ilumine y muestre la llamada sobre el bloqueo.",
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
  const [attemptedRuntimeOnce, setAttemptedRuntimeOnce] = useState(false);
  const [showLockscreenHint, setShowLockscreenHint] = useState(false);

  if (!open || status.allGranted) return null;

  const copy = COPY[language] || COPY.en;
  const anyRuntimeMissing = !status.notification || !status.microphone || !status.camera;

  const handleRuntimeRequest = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const updated = await requestOnboardingRuntimePermissions();
      onStatusUpdated(updated);
      const stillMissingRuntime =
        !updated.notification || !updated.microphone || !updated.camera;
      if (stillMissingRuntime && attemptedRuntimeOnce) {
        await openAppPermissionsSettings();
      } else {
        setAttemptedRuntimeOnce(true);
      }
      if (!stillMissingRuntime && !updated.lockscreenGranted) {
        setShowLockscreenHint(true);
        await openLockscreenOverlaySettings();
      }
      if (updated.allGranted) {
        onClose();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleOpenLockscreenSettings = async () => {
    if (busy) return;
    setBusy(true);
    setShowLockscreenHint(true);
    try {
      await openLockscreenOverlaySettings();
    } finally {
      setBusy(false);
    }
  };

  const handleAllowAll = async () => {
    if (anyRuntimeMissing) {
      await handleRuntimeRequest();
    } else if (!status.lockscreenGranted) {
      await handleOpenLockscreenSettings();
    }
  };

  const rows: Array<{
    key: string;
    granted: boolean;
    icon: typeof Bell;
    label: string;
    reason: string;
    onAllow: () => void;
    useSettingsLabel?: boolean;
  }> = [
    {
      key: "notification",
      granted: status.notification,
      icon: Bell,
      label: copy.items.notification.label,
      reason: copy.items.notification.reason,
      onAllow: () => void handleRuntimeRequest(),
      useSettingsLabel: attemptedRuntimeOnce && !status.notification,
    },
    {
      key: "microphone",
      granted: status.microphone,
      icon: Mic,
      label: copy.items.microphone.label,
      reason: copy.items.microphone.reason,
      onAllow: () => void handleRuntimeRequest(),
      useSettingsLabel: attemptedRuntimeOnce && !status.microphone,
    },
    {
      key: "camera",
      granted: status.camera,
      icon: Camera,
      label: copy.items.camera.label,
      reason: copy.items.camera.reason,
      onAllow: () => void handleRuntimeRequest(),
      useSettingsLabel: attemptedRuntimeOnce && !status.camera,
    },
    {
      key: "lockscreen",
      granted: status.lockscreenGranted,
      icon: Smartphone,
      label: copy.items.lockscreen.label,
      reason: copy.items.lockscreen.reason,
      onAllow: () => void handleOpenLockscreenSettings(),
      useSettingsLabel: true,
    },
  ];

  return (
    <div className="fixed inset-0 z-[145] bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
        <div className="px-5 pt-4 pb-3 bg-[#167BE0] text-white flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-[15.5px] leading-snug">
                {copy.title}
              </h2>
              <p className="text-[12px] text-sky-100 leading-snug mt-0.5">
                {copy.subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.laterBtn}
            className="w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center text-white/90 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-2.5 max-h-[65vh] overflow-y-auto">
          {rows.map((row) => {
            const Icon = row.icon;
            return (
              <div
                key={row.key}
                className="flex items-center gap-3 rounded-xl border border-slate-200/90 bg-slate-50/70 px-3 py-2.5"
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    row.granted
                      ? "bg-emerald-100 text-emerald-600"
                      : "bg-sky-100 text-[#167BE0]"
                  }`}
                >
                  <Icon className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] font-semibold text-slate-900 leading-tight">
                    {row.label}
                  </div>
                  <div className="text-[11.5px] text-slate-600 leading-snug mt-0.5">
                    {row.reason}
                  </div>
                </div>
                {row.granted ? (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-2 py-1 text-[11px] font-semibold text-emerald-700 shrink-0">
                    <Check className="w-3 h-3" strokeWidth={2.5} />
                    {copy.allowedBadge}
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={row.onAllow}
                    className="rounded-lg bg-[#167BE0] hover:bg-[#1269C2] active:scale-95 disabled:opacity-60 text-white text-[11.5px] font-semibold px-2.5 py-1.5 transition shrink-0"
                  >
                    {row.useSettingsLabel ? copy.openSettingsBtn : copy.allowBtn}
                  </button>
                )}
              </div>
            );
          })}

          {showLockscreenHint && !status.lockscreenGranted && (
            <div className="rounded-xl bg-sky-50 border border-sky-200 px-3 py-2 text-[11.5px] text-sky-900 leading-snug">
              {copy.lockscreenNote}
            </div>
          )}
        </div>

        <div className="px-4 pb-4 pt-2 flex items-center gap-2.5 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-[13px] font-semibold py-2.5 transition"
          >
            {copy.laterBtn}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleAllowAll()}
            className="flex-[1.6] rounded-xl bg-[#167BE0] hover:bg-[#1269C2] active:scale-[0.99] disabled:opacity-60 text-white text-[13px] font-semibold py-2.5 shadow-sm transition"
          >
            {copy.allowAll}
          </button>
        </div>
      </div>
    </div>
  );
}
