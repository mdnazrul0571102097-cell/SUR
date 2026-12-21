import { A as floral_blossom_bg_1796906072221_default, an as createLucideIcon, k as floral_botanical_bg_1796906071837_default } from "./index-evm70sR1.js";
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var ChevronRight = createLucideIcon("chevron-right", [["path", {
	d: "m9 18 6-6-6-6",
	key: "mthhwq"
}]]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var ExternalLink = createLucideIcon("external-link", [
	["path", {
		d: "M15 3h6v6",
		key: "1q9fwt"
	}],
	["path", {
		d: "M10 14 21 3",
		key: "gplh6r"
	}],
	["path", {
		d: "M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6",
		key: "a6xqqp"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Languages = createLucideIcon("languages", [
	["path", {
		d: "m5 8 6 6",
		key: "1wu5hv"
	}],
	["path", {
		d: "m4 14 6-6 2-3",
		key: "1k1g8d"
	}],
	["path", {
		d: "M2 5h12",
		key: "or177f"
	}],
	["path", {
		d: "M7 2h1",
		key: "1t2jsx"
	}],
	["path", {
		d: "m22 22-5-10-5 10",
		key: "don7ne"
	}],
	["path", {
		d: "M14 18h6",
		key: "1m8k6r"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var LogOut = createLucideIcon("log-out", [
	["path", {
		d: "m16 17 5-5-5-5",
		key: "1bji2h"
	}],
	["path", {
		d: "M21 12H9",
		key: "dn1m92"
	}],
	["path", {
		d: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4",
		key: "1uf3rs"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Square = createLucideIcon("square", [["rect", {
	width: "18",
	height: "18",
	x: "3",
	y: "3",
	rx: "2",
	key: "afitv7"
}]]);
// src/assets/images/floral_lavender_bg_1796906072486.jpg
var floral_lavender_bg_1796906072486_default = "/assets/floral_lavender_bg_1796906072486-Wt_B8k3O.jpg";
// src/assets/images/floral_rose_bg_1796906073951.jpg
var floral_rose_bg_1796906073951_default = "/assets/floral_rose_bg_1796906073951-DvM1EO0P.jpg";
// src/utils/wallpaperPresets.ts
var SOFT_WALLPAPERS = [
	{
		id: "default",
		group: "soft",
		color: "#F5F7FB"
	},
	{
		id: "soft_blue",
		group: "soft",
		color: "#EBF3FF"
	},
	{
		id: "mint_tint",
		group: "soft",
		color: "#ECFDF5"
	},
	{
		id: "soft_lavender",
		group: "soft",
		color: "#F3F0FF"
	}
];
var SOLID_WALLPAPERS = [
	{
		id: "solid_blue",
		group: "solid",
		color: "#2B6CB0"
	},
	{
		id: "solid_teal",
		group: "solid",
		color: "#0F766E"
	},
	{
		id: "solid_plum",
		group: "solid",
		color: "#5B4B8A"
	},
	{
		id: "solid_slate",
		group: "solid",
		color: "#1E293B"
	}
];
var FLORAL_WALLPAPERS = [
	{
		id: "floral_blossom",
		group: "floral",
		color: "#FDF7F8",
		imageUrl: floral_blossom_bg_1796906072221_default
	},
	{
		id: "floral_botanical",
		group: "floral",
		color: "#F4F8F4",
		imageUrl: floral_botanical_bg_1796906071837_default
	},
	{
		id: "floral_lavender",
		group: "floral",
		color: "#F7F5FC",
		imageUrl: floral_lavender_bg_1796906072486_default
	},
	{
		id: "floral_rose",
		group: "floral",
		color: "#FCF8F1",
		imageUrl: floral_rose_bg_1796906073951_default
	}
];
var ALL_PRESET_COLORS = {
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
	floral_rose: "#FCF8F1"
};
var FLORAL_IMAGE_MAP = {
	floral_blossom: floral_blossom_bg_1796906072221_default,
	floral_botanical: floral_botanical_bg_1796906071837_default,
	floral_lavender: floral_lavender_bg_1796906072486_default,
	floral_rose: floral_rose_bg_1796906073951_default
};
function getWallpaperDisplayStyle(bgId = "default", customUrl) {
	if (bgId === "custom" && customUrl) return {
		style: {
			backgroundColor: "#E2E8F0",
			backgroundImage: `url("${customUrl}")`,
			backgroundSize: "cover",
			backgroundPosition: "center",
			backgroundRepeat: "no-repeat"
		},
		extraClass: "",
		hasCustomPhoto: true
	};
	const floralImg = FLORAL_IMAGE_MAP[bgId];
	if (floralImg) return {
		style: {
			backgroundColor: ALL_PRESET_COLORS[bgId] || "#FDF7F8",
			backgroundImage: `url("${floralImg}")`,
			backgroundSize: "cover",
			backgroundPosition: "center",
			backgroundRepeat: "no-repeat"
		},
		extraClass: "",
		hasCustomPhoto: false
	};
	if (bgId === "ocean_wave") return {
		style: {},
		extraClass: "bg-gradient-to-b from-[#EDF4FF] via-[#F5F8FE] to-[#E2EEFF]",
		hasCustomPhoto: false
	};
	if (bgId === "soft_dots") return {
		style: {},
		extraClass: "bg-[#F4F7FB] bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:18px_18px]",
		hasCustomPhoto: false
	};
	return {
		style: { backgroundColor: ALL_PRESET_COLORS[bgId === "custom" ? "default" : bgId] || "#F5F7FB" },
		extraClass: "",
		hasCustomPhoto: false
	};
}
export { Square as a, ExternalLink as c, getWallpaperDisplayStyle as i, ChevronRight as l, SOFT_WALLPAPERS as n, LogOut as o, SOLID_WALLPAPERS as r, Languages as s, FLORAL_WALLPAPERS as t };
