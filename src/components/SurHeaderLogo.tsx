import { TRANSLATIONS } from "../i18n/translations";
import type { LanguageCode } from "../types/chat";

interface SurHeaderLogoProps {
  language: LanguageCode;
}

export function SurHeaderLogo({ language }: SurHeaderLogoProps) {
  const t = TRANSLATIONS[language];
  return (
    <div className="inline-flex flex-col justify-center text-start select-none">
      <span
        aria-label={t.appName}
        className="font-display font-extrabold text-[23px] leading-none tracking-[-0.025em] text-white [text-shadow:0_2px_4px_rgba(0,0,0,0.22)]"
      >
        SUR
      </span>
      <span className="font-display font-semibold text-[11px] leading-tight tracking-[0.01em] text-white mt-0.5 [text-shadow:0_1px_2px_rgba(0,0,0,0.18)] opacity-100">
        {t.headerTagline}
      </span>
    </div>
  );
}
