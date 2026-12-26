import { useEffect, useState } from "react";

interface AvatarProps {
  name: string;
  src?: string;
  size?: "sm" | "md" | "header" | "lg" | "xl";
  online?: boolean;
  onlineLabel?: string;
  imgClassName?: string;
  borderClassName?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps["size"]>, string> = {
  sm: "w-9 h-9 text-xs",
  md: "w-12 h-12 text-sm",
  header: "w-[41px] h-[41px] text-sm",
  lg: "w-14 h-14 text-base",
  xl: "w-20 h-20 text-xl",
};

const PALETTE = [
  "bg-[#167BE0] text-white",
  "bg-sky-600 text-white",
  "bg-indigo-600 text-white",
  "bg-teal-600 text-white",
  "bg-cyan-700 text-white",
];

function getInitials(name?: string | null): string {
  const safe = typeof name === "string" ? name.trim() : "";
  const parts = safe.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function pickTone(name?: string | null): string {
  const safe = typeof name === "string" ? name : "";
  let hash = 0;
  for (let i = 0; i < safe.length; i++) {
    hash = (hash * 31 + safe.charCodeAt(i)) >>> 0;
  }
  return PALETTE[hash % PALETTE.length];
}

export function Avatar({
  name,
  src,
  size = "md",
  online,
  onlineLabel,
  imgClassName,
  borderClassName,
}: AvatarProps) {
  const [imgError, setImgError] = useState(false);
  useEffect(() => {
    setImgError(false);
  }, [src]);
  const safeName = typeof name === "string" && name.trim() ? name : "SUR User";
  const showImage = Boolean(src) && !imgError;

  return (
    <div className="relative inline-flex shrink-0">
      {showImage ? (
        <img
          src={src}
          alt={safeName}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className={`${SIZE_CLASSES[size]} rounded-full object-cover bg-slate-200 ${imgClassName || ""} ${borderClassName || ""}`}
        />
      ) : (
        <div
          aria-label={safeName}
          className={`${SIZE_CLASSES[size]} ${pickTone(safeName)} rounded-full flex items-center justify-center font-display font-semibold select-none ${borderClassName || ""}`}
        >
          {getInitials(safeName)}
        </div>
      )}
      {online === true && (
        <span
          {...(onlineLabel ? { "aria-label": onlineLabel } : { "aria-hidden": true })}
          className="absolute bottom-0 end-0 w-3.5 h-3.5 rounded-full bg-[#1FD142] ring-2 ring-white"
        />
      )}
    </div>
  );
}
