import { useMemo, useState } from "react";
import { Search, X, Check } from "lucide-react";
import { COUNTRY_CODES } from "../utils/phone";
import type { CountryOption } from "../types/chat";

interface CountryPickerModalProps {
  open: boolean;
  selectedDialCode: string;
  selectedIso: string;
  title: string;
  searchPlaceholder: string;
  closeLabel?: string;
  onSelect: (country: CountryOption) => void;
  onClose: () => void;
}

export function CountryPickerModal({
  open,
  selectedDialCode,
  selectedIso,
  title,
  searchPlaceholder,
  closeLabel,
  onSelect,
  onClose,
}: CountryPickerModalProps) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COUNTRY_CODES;
    return COUNTRY_CODES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.nativeName.toLowerCase().includes(q) ||
        c.dialCode.includes(q) ||
        c.iso.toLowerCase().includes(q)
    );
  }, [query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-slate-950/45 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[82vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1 bg-slate-300 rounded-full mx-auto mt-2.5" />

        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100">
          <h3 className="font-display font-semibold text-base text-slate-900">
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            {...(closeLabel ? { "aria-label": closeLabel } : {})}
            className="min-h-[44px] min-w-[44px] -me-2 flex items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-4 py-3 border-b border-slate-100">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-slate-400 absolute start-3.5 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              autoFocus
              className="w-full h-11 ps-10 pe-4 rounded-xl bg-slate-100 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto sur-scroll divide-y divide-slate-100 pb-safe">
          {filtered.map((country) => {
            const isSelected =
              country.iso === selectedIso && country.dialCode === selectedDialCode;
            return (
              <button
                key={`${country.iso}-${country.dialCode}`}
                type="button"
                onClick={() => {
                  onSelect(country);
                  setQuery("");
                  onClose();
                }}
                className="w-full min-h-[52px] px-5 py-2.5 flex items-center justify-between gap-3 text-start hover:bg-slate-50 active:bg-slate-100 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-xl leading-none shrink-0" aria-hidden="true">
                    {country.flag}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {country.name}
                    </div>
                    {country.nativeName !== country.name && (
                      <div className="text-xs text-slate-500 truncate">
                        {country.nativeName}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-sm font-medium text-slate-700 tabular-nums" dir="ltr">
                    {country.dialCode}
                  </span>
                  {isSelected && <Check className="w-4 h-4 text-[#167BE0]" />}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
