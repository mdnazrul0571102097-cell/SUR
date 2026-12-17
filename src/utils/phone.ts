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

export interface CountryPhoneRule {
  iso: string;
  dialCode: string;
  pattern: RegExp;
  minDigits: number;
  maxDigits: number;
}

export const COUNTRY_PHONE_RULES: Record<string, CountryPhoneRule> = {
  BD: { iso: "BD", dialCode: "+880", pattern: /^1[3-9]\d{8}$/, minDigits: 10, maxDigits: 10 },
  SA: { iso: "SA", dialCode: "+966", pattern: /^5\d{8}$/, minDigits: 9, maxDigits: 9 },
  AE: { iso: "AE", dialCode: "+971", pattern: /^5\d{8}$/, minDigits: 9, maxDigits: 9 },
  IN: { iso: "IN", dialCode: "+91", pattern: /^[6-9]\d{9}$/, minDigits: 10, maxDigits: 10 },
  PK: { iso: "PK", dialCode: "+92", pattern: /^3\d{9}$/, minDigits: 10, maxDigits: 10 },
  MY: { iso: "MY", dialCode: "+60", pattern: /^1\d{8,9}$/, minDigits: 9, maxDigits: 10 },
  SG: { iso: "SG", dialCode: "+65", pattern: /^[89]\d{7}$/, minDigits: 8, maxDigits: 8 },
  QA: { iso: "QA", dialCode: "+974", pattern: /^[3567]\d{7}$/, minDigits: 8, maxDigits: 8 },
  KW: { iso: "KW", dialCode: "+965", pattern: /^[4569]\d{7}$/, minDigits: 8, maxDigits: 8 },
  OM: { iso: "OM", dialCode: "+968", pattern: /^[79]\d{7}$/, minDigits: 8, maxDigits: 8 },
  BH: { iso: "BH", dialCode: "+973", pattern: /^[36]\d{7}$/, minDigits: 8, maxDigits: 8 },
  US: { iso: "US", dialCode: "+1", pattern: /^[2-9]\d{2}[2-9]\d{6}$/, minDigits: 10, maxDigits: 10 },
  GB: { iso: "GB", dialCode: "+44", pattern: /^7\d{9}$/, minDigits: 10, maxDigits: 10 },
  CA: { iso: "CA", dialCode: "+1", pattern: /^[2-9]\d{2}[2-9]\d{6}$/, minDigits: 10, maxDigits: 10 },
  EG: { iso: "EG", dialCode: "+20", pattern: /^1[0125]\d{8}$/, minDigits: 10, maxDigits: 10 },
  TR: { iso: "TR", dialCode: "+90", pattern: /^5\d{9}$/, minDigits: 10, maxDigits: 10 },
  ID: { iso: "ID", dialCode: "+62", pattern: /^8\d{8,11}$/, minDigits: 9, maxDigits: 12 },
  DE: { iso: "DE", dialCode: "+49", pattern: /^1[567]\d{8,9}$/, minDigits: 10, maxDigits: 11 },
  FR: { iso: "FR", dialCode: "+33", pattern: /^[67]\d{8}$/, minDigits: 9, maxDigits: 9 },
  IT: { iso: "IT", dialCode: "+39", pattern: /^3\d{8,9}$/, minDigits: 9, maxDigits: 10 },
  ES: { iso: "ES", dialCode: "+34", pattern: /^[67]\d{8}$/, minDigits: 9, maxDigits: 9 },
  AU: { iso: "AU", dialCode: "+61", pattern: /^4\d{8}$/, minDigits: 9, maxDigits: 9 },
  JP: { iso: "JP", dialCode: "+81", pattern: /^[789]0\d{8}$/, minDigits: 10, maxDigits: 10 },
  KR: { iso: "KR", dialCode: "+82", pattern: /^1[016789]\d{7,8}$/, minDigits: 9, maxDigits: 10 },
  CN: { iso: "CN", dialCode: "+86", pattern: /^1[3-9]\d{9}$/, minDigits: 11, maxDigits: 11 },
  NP: { iso: "NP", dialCode: "+977", pattern: /^9[678]\d{8}$/, minDigits: 10, maxDigits: 10 },
  LK: { iso: "LK", dialCode: "+94", pattern: /^7\d{8}$/, minDigits: 9, maxDigits: 9 },
  MV: { iso: "MV", dialCode: "+960", pattern: /^[79]\d{6}$/, minDigits: 7, maxDigits: 7 },
  TH: { iso: "TH", dialCode: "+66", pattern: /^[689]\d{8}$/, minDigits: 9, maxDigits: 9 },
  VN: { iso: "VN", dialCode: "+84", pattern: /^[35789]\d{8}$/, minDigits: 9, maxDigits: 9 },
  PH: { iso: "PH", dialCode: "+63", pattern: /^9\d{9}$/, minDigits: 10, maxDigits: 10 },
  BR: { iso: "BR", dialCode: "+55", pattern: /^[1-9]{2}(?:9\d{8}|[6-9]\d{7})$/, minDigits: 10, maxDigits: 11 },
  NG: { iso: "NG", dialCode: "+234", pattern: /^[789][01]\d{8}$/, minDigits: 10, maxDigits: 10 },
  ZA: { iso: "ZA", dialCode: "+27", pattern: /^[678]\d{8}$/, minDigits: 9, maxDigits: 9 },
  JO: { iso: "JO", dialCode: "+962", pattern: /^7[789]\d{7}$/, minDigits: 9, maxDigits: 9 },
  IQ: { iso: "IQ", dialCode: "+964", pattern: /^7[3-9]\d{8}$/, minDigits: 10, maxDigits: 10 },
  LB: { iso: "LB", dialCode: "+961", pattern: /^(?:3\d{6}|(?:7[01689]|81)\d{6})$/, minDigits: 7, maxDigits: 8 },
  MA: { iso: "MA", dialCode: "+212", pattern: /^[567]\d{8}$/, minDigits: 9, maxDigits: 9 },
};

export function findCountryOption(
  dialCode: string,
  countryIso?: string
): CountryOption | undefined {
  if (countryIso) {
    const byIso = COUNTRY_CODES.find(
      (c) => c.iso.toUpperCase() === countryIso.trim().toUpperCase()
    );
    if (byIso) return byIso;
  }
  const cleanCode = "+" + dialCode.replace(/\D/g, "");
  return COUNTRY_CODES.find((c) => c.dialCode === cleanCode);
}

export function formatPhoneE164(
  dialCode: string,
  rawInput: string
): { e164: string; localCleaned: string; hadLeadingZero: boolean } {
  const cleanCode = "+" + dialCode.replace(/\D/g, "");
  const compact = rawInput.trim().replace(/[\s\-()]/g, "");
  const strippedInput = compact.startsWith(cleanCode)
    ? compact.slice(cleanCode.length)
    : rawInput;
  const digits = strippedInput.replace(/\D/g, "");
  const hadLeadingZero = digits.startsWith("0");
  const localCleaned = digits.replace(/^0+/, "");
  return {
    e164: `${cleanCode}${localCleaned}`,
    localCleaned,
    hadLeadingZero,
  };
}

export function isValidE164(e164: string): boolean {
  return /^\+[1-9]\d{5,14}$/.test(e164);
}

export interface CountryPhoneValidationResult {
  valid: boolean;
  e164: string;
  localCleaned: string;
  hadLeadingZero: boolean;
  country?: CountryOption;
  reason?: "invalid_country" | "mismatch_country_prefix" | "invalid_format";
}

export function validatePhoneForCountry(
  dialCode: string,
  rawInput: string,
  countryIso?: string
): CountryPhoneValidationResult {
  const cleanCode = "+" + dialCode.replace(/\D/g, "");
  const compact = rawInput.trim().replace(/[\s\-()]/g, "");
  const country = findCountryOption(cleanCode, countryIso);

  if (!/^\+\d{1,4}$/.test(cleanCode) || !country) {
    const formatted = formatPhoneE164(dialCode, rawInput);
    return {
      valid: false,
      ...formatted,
      country,
      reason: "invalid_country",
    };
  }

  // Reject numbers explicitly prefixed with a different country's +code (e.g. +966... inside +880)
  if (compact.startsWith("+") && !compact.startsWith(cleanCode)) {
    const formatted = formatPhoneE164(cleanCode, rawInput);
    return {
      valid: false,
      ...formatted,
      country,
      reason: "mismatch_country_prefix",
    };
  }

  const formatted = formatPhoneE164(cleanCode, rawInput);
  if (!isValidE164(formatted.e164)) {
    return {
      valid: false,
      ...formatted,
      country,
      reason: "invalid_format",
    };
  }

  const rule = COUNTRY_PHONE_RULES[country.iso];
  if (rule) {
    const matchesRule =
      formatted.localCleaned.length >= rule.minDigits &&
      formatted.localCleaned.length <= rule.maxDigits &&
      rule.pattern.test(formatted.localCleaned);
    if (!matchesRule) {
      return {
        valid: false,
        ...formatted,
        country,
        reason: "invalid_format",
      };
    }
  }

  return {
    valid: true,
    ...formatted,
    country,
  };
}

export function isValidPhoneForCountry(
  dialCode: string,
  rawInput: string,
  countryIso?: string
): boolean {
  return validatePhoneForCountry(dialCode, rawInput, countryIso).valid;
}

export function formatCountryPhoneError(
  result: CountryPhoneValidationResult,
  language = "en"
): string {
  const c = result.country;
  if (!c) {
    return language === "bn"
      ? "অনুগ্রহ করে সঠিক কান্ট্রি কোড নির্বাচন করুন।"
      : "Please select a valid country code.";
  }
  const example = c.example;
  if (language === "bn") {
    return `অনুগ্রহ করে ${c.nativeName} (${c.dialCode})-এর সঠিক মোবাইল নাম্বার দিন (যেমন: ${example})।`;
  }
  if (language === "ar") {
    return `يرجى إدخال رقم هاتف صحيح لدولة ${c.nativeName} (${c.dialCode}) مثل: ${example}.`;
  }
  if (language === "ur") {
    return `براہ کرم ${c.name} (${c.dialCode}) کا درست موبائل نمبر درج کریں (مثال: ${example})۔`;
  }
  if (language === "hi") {
    return `कृपया ${c.name} (${c.dialCode}) का मान्य मोबाइल नंबर दर्ज करें (उदाहरण: ${example})।`;
  }
  if (language === "es") {
    return `Por favor escribe un número móvil válido de ${c.name} (${c.dialCode}), ej.: ${example}.`;
  }
  return `Please enter a valid ${c.name} (${c.dialCode}) mobile number (e.g. ${example}).`;
}
