import type { CSSProperties } from "react";
import type { ChatBackgroundId } from "../types/chat";
import floralBlossomImg from "../assets/images/floral_blossom_bg_1796906072221.jpg";
import floralBotanicalImg from "../assets/images/floral_botanical_bg_1796906071837.jpg";
import floralLavenderImg from "../assets/images/floral_lavender_bg_1796906072486.jpg";
import floralRoseImg from "../assets/images/floral_rose_bg_1796906073951.jpg";

export interface WallpaperOptionMeta {
  id: Exclude<ChatBackgroundId, "custom">;
  group: "soft" | "solid" | "floral";
  color: string;
  imageUrl?: string;
}

export const SOFT_WALLPAPERS: WallpaperOptionMeta[] = [
  { id: "default", group: "soft", color: "#F5F7FB" },
  { id: "soft_blue", group: "soft", color: "#EBF3FF" },
  { id: "mint_tint", group: "soft", color: "#ECFDF5" },
  { id: "soft_lavender", group: "soft", color: "#F3F0FF" },
];

export const SOLID_WALLPAPERS: WallpaperOptionMeta[] = [
  { id: "solid_blue", group: "solid", color: "#2B6CB0" },
  { id: "solid_teal", group: "solid", color: "#0F766E" },
  { id: "solid_plum", group: "solid", color: "#5B4B8A" },
  { id: "solid_slate", group: "solid", color: "#1E293B" },
];

export const FLORAL_WALLPAPERS: WallpaperOptionMeta[] = [
  {
    id: "floral_blossom",
    group: "floral",
    color: "#FDF7F8",
    imageUrl: floralBlossomImg,
  },
  {
    id: "floral_botanical",
    group: "floral",
    color: "#F4F8F4",
    imageUrl: floralBotanicalImg,
  },
  {
    id: "floral_lavender",
    group: "floral",
    color: "#F7F5FC",
    imageUrl: floralLavenderImg,
  },
  {
    id: "floral_rose",
    group: "floral",
    color: "#FCF8F1",
    imageUrl: floralRoseImg,
  },
];

const ALL_PRESET_COLORS: Record<Exclude<ChatBackgroundId, "custom">, string> = {
  default: "#F5F7FB",
  soft_blue: "#EBF3FF",
  cool_gray: "#ECEFF4",
  mint_tint: "#ECFDF5",
  warm_sand: "#FAF5EB",
  soft_lavender: "#F3F0FF",
  ocean_wave: "#EDF4FF",
  soft_dots: "#F4F7FB",
  solid_blue: "#2B6CB0",
  solid_teal: "#0F766E",
  solid_plum: "#5B4B8A",
  solid_slate: "#1E293B",
  floral_blossom: "#FDF7F8",
  floral_botanical: "#F4F8F4",
  floral_lavender: "#F7F5FC",
  floral_rose: "#FCF8F1",
};

const FLORAL_IMAGE_MAP: Partial<Record<ChatBackgroundId, string>> = {
  floral_blossom: floralBlossomImg,
  floral_botanical: floralBotanicalImg,
  floral_lavender: floralLavenderImg,
  floral_rose: floralRoseImg,
};

export function getWallpaperDisplayStyle(
  bgId: ChatBackgroundId = "default",
  customUrl?: string | null
): { style: CSSProperties; extraClass: string; hasCustomPhoto: boolean } {
  if (bgId === "custom" && customUrl) {
    return {
      style: {
        backgroundColor: "#E2E8F0",
        backgroundImage: `url("${customUrl}")`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundRepeat: "no-repeat",
      },
      extraClass: "",
      hasCustomPhoto: true,
    };
  }

  const floralImg = FLORAL_IMAGE_MAP[bgId];
  if (floralImg) {
    return {
      style: {
        backgroundColor: ALL_PRESET_COLORS[bgId as Exclude<ChatBackgroundId, "custom">] || "#FDF7F8",
        backgroundImage: `url("${floralImg}")`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundRepeat: "no-repeat",
      },
      extraClass: "",
      hasCustomPhoto: false,
    };
  }

  if (bgId === "ocean_wave") {
    return {
      style: {},
      extraClass: "bg-gradient-to-b from-[#EDF4FF] via-[#F5F8FE] to-[#E2EEFF]",
      hasCustomPhoto: false,
    };
  }

  if (bgId === "soft_dots") {
    return {
      style: {},
      extraClass:
        "bg-[#F4F7FB] bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:18px_18px]",
      hasCustomPhoto: false,
    };
  }

  const safeId = (bgId === "custom" ? "default" : bgId) as Exclude<ChatBackgroundId, "custom">;
  return {
    style: {
      backgroundColor: ALL_PRESET_COLORS[safeId] || "#F5F7FB",
    },
    extraClass: "",
    hasCustomPhoto: false,
  };
}
