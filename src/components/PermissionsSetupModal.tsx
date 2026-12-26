import { useState } from "react";
import { Bell, Camera, Mic, ShieldCheck, Smartphone } from "lucide-react";
import type { LanguageCode } from "../types/chat";
import {
  areRequiredPermissionsSatisfied,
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

type PermissionStepKey = "notification" | "microphone" | "camera" | "lockscreen";

interface PermissionCopy {
  stepLabel: (step: number, total: number) => string;
  allowBtn: string;
  openSettingsBtn: string;
  openSurSettingsBtn: string;
  continueBtn: string;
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
    stepLabel: (step, total) => `Step ${step} of ${total}`,
    allowBtn: "Allow",
    openSettingsBtn: "Open SUR Settings",
    openSurSettingsBtn: "Open SUR Settings",
    continueBtn: "Continue",
    lockscreenNote:
      "Inside SUR settings, enable Notifications / Display over other apps or Lock screen display, then press Back.",
    items: {
      notification: {
        label: "Allow Notifications",
        reason: "So incoming calls and new messages arrive promptly even when your phone is locked.",
      },
      microphone: {
        label: "Allow Microphone",
        reason: "So your voice works clearly from the very first call you make or answer.",
      },
      camera: {
        label: "Allow Camera",
        reason: "So your camera preview opens immediately on your very first video call.",
      },
      lockscreen: {
        label: "Allow Lock Screen Display",
        reason: "So the screen lights up and shows incoming calls right over the lock screen.",
      },
    },
  },
  bn: {
    stepLabel: (step, total) => `ধাপ ${step} / ${total}`,
    allowBtn: "অনুমতি দিন",
    openSettingsBtn: "SUR সেটিংস খুলুন",
    openSurSettingsBtn: "SUR সেটিংস খুলুন",
    continueBtn: "এগিয়ে যান",
    lockscreenNote:
      "SUR-এর সেটিংসে গিয়ে লক স্ক্রিন / Display over other apps চালু করে Back চাপুন।",
    items: {
      notification: {
        label: "নোটিফিকেশন চালু করুন",
        reason: "ফোন লক বা অ্যাপ বন্ধ থাকলেও যেন কল ও মেসেজ দ্রুত পৌঁছায়।",
      },
      microphone: {
        label: "মাইক্রোফোন চালু করুন",
        reason: "প্রথম কল ধরার বা করার সাথে সাথেই যেন আপনার কথা শোনা যায়।",
      },
      camera: {
        label: "ক্যামেরা চালু করুন",
        reason: "প্রথম ভিডিও কলেই যেন আপনার ক্যামেরা সাথে সাথে চালু হয়।",
      },
      lockscreen: {
        label: "লক পর্দায় কল দেখানো",
        reason: "যেন প্রথম কল আসলেই ফোনের আলো জ্বলে ওঠে এবং লক পর্দায় কল দেখায়।",
      },
    },
  },
  ar: {
    stepLabel: (step, total) => `الخطوة ${step} من ${total}`,
    allowBtn: "سماح",
    openSettingsBtn: "فتح إعدادات SUR",
    openSurSettingsBtn: "فتح إعدادات SUR",
    continueBtn: "متابعة",
    lockscreenNote:
      "في إعدادات SUR، فعّل العرض على شاشة القفل / فوق التطبيقات ثم اضغط رجوع.",
    items: {
      notification: {
        label: "السماح بالإشعارات",
        reason: "لوصول المكالمات والرسائل فوراً حتى عند قفل الهاتف.",
      },
      microphone: {
        label: "السماح بالميكروفون",
        reason: "لسماع صوتك بوضوح من أول مكالمة تجريها أو ترد عليها.",
      },
      camera: {
        label: "السماح بالكاميرا",
        reason: "لتشغيل الكاميرا مباشرة من أول مكالمة فيديو.",
      },
      lockscreen: {
        label: "الظهور على شاشة القفل",
        reason: "لإضاءة الشاشة وإظهار المكالمة الواردة فوق شاشة القفل.",
      },
    },
  },
  ur: {
    stepLabel: (step, total) => `مرحلہ ${step} / ${total}`,
    allowBtn: "اجازت دیں",
    openSettingsBtn: "SUR سیٹنگز کھولیں",
    openSurSettingsBtn: "SUR سیٹنگز کھولیں",
    continueBtn: "آگے بڑھیں",
    lockscreenNote:
      "SUR کی سیٹنگز میں لاک اسکرین / Display over other apps آن کر کے واپس آئیں۔",
    items: {
      notification: {
        label: "نوٹیفکیشن کی اجازت",
        reason: "تاکہ فون لاک ہونے پر بھی کال اور پیغام فوری مل سکیں۔",
      },
      microphone: {
        label: "مائیکروفون کی اجازت",
        reason: "تاکہ پہلی ہی کال پر آپ کی آواز فوراً سنائی دے۔",
      },
      camera: {
        label: "کیمرہ کی اجازت",
        reason: "تاکہ پہلی ویڈیو کال پر ہی کیمرہ فوراً آن ہو۔",
      },
      lockscreen: {
        label: "لاک اسکرین پر کال دکھائیں",
        reason: "تاکہ کال آنے پر اسکرین روشن ہو اور لاک اسکرین پر کال نظر آئے۔",
      },
    },
  },
  hi: {
    stepLabel: (step, total) => `चरण ${step} / ${total}`,
    allowBtn: "अनुमति दें",
    openSettingsBtn: "SUR सेटिंग्स खोलें",
    openSurSettingsBtn: "SUR सेटिंग्स खोलें",
    continueBtn: "आगे बढ़ें",
    lockscreenNote:
      "SUR की सेटिंग्स में Lock screen / Display over other apps चालू करके Back दबाएं।",
    items: {
      notification: {
        label: "नोटिफिकेशन की अनुमति दें",
        reason: "ताकि फोन लॉक या बंद होने पर भी कॉल और मैसेज तुरंत मिलें।",
      },
      microphone: {
        label: "माइक्रोफ़ोन की अनुमति दें",
        reason: "ताकि पहली कॉल से ही आपकी आवाज़ तुरंत सुनाई दे।",
      },
      camera: {
        label: "कैमरा की अनुमति दें",
        reason: "ताकि पहली वीडियो कॉल में ही कैमरा तुरंत चालू हो जाए।",
      },
      lockscreen: {
        label: "लॉक स्क्रीन पर कॉल दिखाएं",
        reason: "ताकि कॉल आने पर स्क्रीन जले और लॉक स्क्रीन पर कॉल दिखे।",
      },
    },
  },
  es: {
    stepLabel: (step, total) => `Paso ${step} de ${total}`,
    allowBtn: "Permitir",
    openSettingsBtn: "Abrir ajustes de SUR",
    openSurSettingsBtn: "Abrir ajustes de SUR",
    continueBtn: "Continuar",
    lockscreenNote:
      "En los ajustes de SUR, activa Mostrar sobre otras apps / pantalla de bloqueo y vuelve atrás.",
    items: {
      notification: {
        label: "Permitir notificaciones",
        reason: "Para recibir llamadas y mensajes al instante incluso con el teléfono bloqueado.",
      },
      microphone: {
        label: "Permitir micrófono",
        reason: "Para que tu voz se escuche desde la primera llamada.",
      },
      camera: {
        label: "Permitir cámara",
        reason: "Para que la cámara se active en tu primera videollamada.",
      },
      lockscreen: {
        label: "Mostrar en pantalla bloqueada",
        reason: "Para que la pantalla se encienda y muestre llamadas entrantes sobre el bloqueo.",
      },
    },
  },
};

const ORDERED_STEPS: PermissionStepKey[] = [
  "notification",
  "microphone",
  "camera",
  "lockscreen",
];

export function PermissionsSetupModal({
  open,
  language,
  status,
  onStatusUpdated,
  onClose,
}: PermissionsSetupModalProps) {
  const [busy, setBusy] = useState(false);
  const [attemptedSteps, setAttemptedSteps] = useState<Partial<Record<PermissionStepKey, boolean>>>({});
  const [visitedLockscreenSettings, setVisitedLockscreenSettings] = useState(false);

  if (!open || areRequiredPermissionsSatisfied(status)) return null;

  const copy = COPY[language] || COPY.en;
  const currentStep: PermissionStepKey = !status.notification
    ? "notification"
    : !status.microphone
      ? "microphone"
      : !status.camera
        ? "camera"
        : "lockscreen";

  const stepNumber = ORDERED_STEPS.indexOf(currentStep) + 1;
  const totalSteps = ORDERED_STEPS.length;

  const Icon =
    currentStep === "notification"
      ? Bell
      : currentStep === "microphone"
        ? Mic
        : currentStep === "camera"
          ? Camera
          : Smartphone;

  const itemCopy = copy.items[currentStep];
  const isLockscreenStep = currentStep === "lockscreen";
  const alreadyTriedCurrent = Boolean(attemptedSteps[currentStep]);
  const sdkInt = typeof status.sdkInt === "number" ? status.sdkInt : 33;
  const canContinueAfterSettings =
    isLockscreenStep &&
    visitedLockscreenSettings &&
    (sdkInt < 34 || status.fullScreenIntent);

  const handlePrimaryAction = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (isLockscreenStep) {
        setVisitedLockscreenSettings(true);
        await openLockscreenOverlaySettings();
        return;
      }

      if (alreadyTriedCurrent) {
        await openAppPermissionsSettings();
        return;
      }

      const updated = await requestSingleOnboardingPermission(currentStep);
      onStatusUpdated(updated);
      setAttemptedSteps((prev) => ({ ...prev, [currentStep]: true }));
      if (areRequiredPermissionsSatisfied(updated)) {
        onClose();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleContinueLockscreen = () => {
    markLockscreenSetupAcknowledged();
    onStatusUpdated({ ...status });
    onClose();
  };

  const buttonLabel = isLockscreenStep
    ? copy.openSurSettingsBtn
    : alreadyTriedCurrent
      ? copy.openSettingsBtn
      : copy.allowBtn;

  return (
    <div className="fixed inset-0 z-[145] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
        <div className="px-5 pt-4 pb-3.5 bg-[#167BE0] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4.5 h-4.5 text-white" />
            </div>
            <span className="font-display font-bold text-[14.5px]">SUR</span>
          </div>
          <span className="text-[12px] font-semibold text-sky-100">
            {copy.stepLabel(stepNumber, totalSteps)}
          </span>
        </div>

        <div className="px-5 py-6 flex flex-col items-center text-center">
          <div className="w-16 h-16 rounded-2xl bg-sky-50 border border-sky-100 text-[#167BE0] flex items-center justify-center mb-4">
            <Icon className="w-8 h-8" strokeWidth={2} />
          </div>

          <h2 className="font-display font-bold text-[18px] text-slate-900 leading-snug">
            {itemCopy.label}
          </h2>
          <p className="text-[13px] text-slate-600 leading-relaxed mt-2">
            {itemCopy.reason}
          </p>

          {isLockscreenStep && visitedLockscreenSettings && (
            <div className="mt-4 w-full rounded-xl bg-sky-50 border border-sky-200 px-3 py-2 text-[11.5px] text-sky-900 leading-snug">
              {copy.lockscreenNote}
            </div>
          )}

          <div className="w-full mt-6 space-y-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handlePrimaryAction()}
              className="w-full rounded-xl bg-[#167BE0] hover:bg-[#1269C2] active:scale-[0.99] disabled:opacity-60 text-white text-[14px] font-semibold py-3 shadow-sm transition"
            >
              {buttonLabel}
            </button>

            {canContinueAfterSettings && (
              <button
                type="button"
                disabled={busy}
                onClick={handleContinueLockscreen}
                className="w-full rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-[13.5px] font-semibold py-2.5 transition"
              >
                {copy.continueBtn}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
