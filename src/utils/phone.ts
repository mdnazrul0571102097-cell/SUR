import type { CountryOption } from "../types/chat";

export const COUNTRY_CODES: CountryOption[] = [
  { iso: "BD", name: "Bangladesh", nativeName: "বাংলাদেশ", dialCode: "+880", flag: "🇧🇩", example: "1712345678" },
  { iso: "SA", name: "Saudi Arabia", nativeName: "السعودية", dialCode: "+966", flag: "🇸🇦", example: "501234567" },
  { iso: "AE", name: "United Arab Emirates", nativeName: "الإمارات", dialCode: "+971", flag: "🇦🇪", example: "509876543" },
  { iso: "IN", name: "India", nativeName: "भारत", dialCode: "+91", flag: "🇮🇳", example: "9876543210" },
  { iso: "PK", name: "Pakistan", nativeName: "پاکستان", dialCode: "+92", flag: "🇵🇰", example: "3001234567" },
  { iso: "MY", name: "Malaysia", nativeName: "Malaysia", dialCode: "+60", flag: "🇲🇾", example: "123456789" },
  { iso: "SG", name: "Singapore", nativeName: "Singapore", dialCode: "+65", flag: "🇸🇬", example: "81234567" },
  { iso: "QA", name: "Qatar", nativeName: "قطر", dialCode: "+974", flag: "🇶🇦", example: "55123456" },
  { iso: "KW", name: "Kuwait", nativeName: "الكويت", dialCode: "+965", flag: "🇰🇼", example: "50123456" },
  { iso: "OM", name: "Oman", nativeName: "عُمان", dialCode: "+968", flag: "🇴🇲", example: "92123456" },
  { iso: "BH", name: "Bahrain", nativeName: "البحرين", dialCode: "+973", flag: "🇧🇭", example: "36123456" },
  { iso: "US", name: "United States", nativeName: "United States", dialCode: "+1", flag: "🇺🇸", example: "4155550132" },
  { iso: "GB", name: "United Kingdom", nativeName: "United Kingdom", dialCode: "+44", flag: "🇬🇧", example: "7700900123" },
  { iso: "CA", name: "Canada", nativeName: "Canada", dialCode: "+1", flag: "🇨🇦", example: "4165550199" },
  { iso: "EG", name: "Egypt", nativeName: "مصر", dialCode: "+20", flag: "🇪🇬", example: "1001234567" },
  { iso: "TR", name: "Turkey", nativeName: "Türkiye", dialCode: "+90", flag: "🇹🇷", example: "5321234567" },
  { iso: "ID", name: "Indonesia", nativeName: "Indonesia", dialCode: "+62", flag: "🇮🇩", example: "8123456789" },
  { iso: "DE", name: "Germany", nativeName: "Deutschland", dialCode: "+49", flag: "🇩🇪", example: "15123456789" },
  { iso: "FR", name: "France", nativeName: "France", dialCode: "+33", flag: "🇫🇷", example: "612345678" },
  { iso: "IT", name: "Italy", nativeName: "Italia", dialCode: "+39", flag: "🇮🇹", example: "3123456789" },
  { iso: "ES", name: "Spain", nativeName: "España", dialCode: "+34", flag: "🇪🇸", example: "612345678" },
  { iso: "AU", name: "Australia", nativeName: "Australia", dialCode: "+61", flag: "🇦🇺", example: "412345678" },
  { iso: "JP", name: "Japan", nativeName: "日本", dialCode: "+81", flag: "🇯🇵", example: "9012345678" },
  { iso: "KR", name: "South Korea", nativeName: "한국", dialCode: "+82", flag: "🇰🇷", example: "1012345678" },
  { iso: "CN", name: "China", nativeName: "中国", dialCode: "+86", flag: "🇨🇳", example: "13800138000" },
  { iso: "NP", name: "Nepal", nativeName: "नेपाल", dialCode: "+977", flag: "🇳🇵", example: "9841234567" },
  { iso: "LK", name: "Sri Lanka", nativeName: "ශ්‍රී ලංකාව", dialCode: "+94", flag: "🇱🇰", example: "712345678" },
  { iso: "MV", name: "Maldives", nativeName: "ދިވެހިރާއްޖެ", dialCode: "+960", flag: "🇲🇻", example: "7771234" },
  { iso: "TH", name: "Thailand", nativeName: "ไทย", dialCode: "+66", flag: "🇹🇭", example: "812345678" },
  { iso: "VN", name: "Vietnam", nativeName: "Việt Nam", dialCode: "+84", flag: "🇻🇳", example: "912345678" },
  { iso: "PH", name: "Philippines", nativeName: "Philippines", dialCode: "+63", flag: "🇵🇭", example: "9171234567" },
  { iso: "BR", name: "Brazil", nativeName: "Brasil", dialCode: "+55", flag: "🇧🇷", example: "11999999999" },
  { iso: "NG", name: "Nigeria", nativeName: "Nigeria", dialCode: "+234", flag: "🇳🇬", example: "8012345678" },
  { iso: "ZA", name: "South Africa", nativeName: "South Africa", dialCode: "+27", flag: "🇿🇦", example: "821234567" },
  { iso: "JO", name: "Jordan", nativeName: "الأردن", dialCode: "+962", flag: "🇯🇴", example: "791234567" },
  { iso: "IQ", name: "Iraq", nativeName: "العراق", dialCode: "+964", flag: "🇮🇶", example: "7701234567" },
  { iso: "LB", name: "Lebanon", nativeName: "لبنان", dialCode: "+961", flag: "🇱🇧", example: "3123456" },
  { iso: "MA", name: "Morocco", nativeName: "المغرب", dialCode: "+212", flag: "🇲🇦", example: "612345678" },
];

export function formatPhoneE164(
  dialCode: string,
  rawInput: string
): { e164: string; localCleaned: string; hadLeadingZero: boolean } {
  const digits = rawInput.replace(/\D/g, "");
  const hadLeadingZero = digits.startsWith("0");
  const localCleaned = digits.replace(/^0+/, "");
  const cleanCode = "+" + dialCode.replace(/\D/g, "");
  return {
    e164: `${cleanCode}${localCleaned}`,
    localCleaned,
    hadLeadingZero,
  };
}

export function isValidE164(e164: string): boolean {
  return /^\+[1-9]\d{5,14}$/.test(e164);
}
