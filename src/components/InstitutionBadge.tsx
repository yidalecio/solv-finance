import React from "react";
import type { Institution } from "@/types/finance";

const INSTITUTION_STYLES: Record<
  Institution,
  { label: string; badgeClass: string; bgHex: string; fgHex: string }
> = {
  inter: {
    label: "Inter",
    badgeClass: "bg-orange-500/15 text-orange-400 border-orange-500/30",
    bgHex: "#FF7A00",
    fgHex: "#FFFFFF",
  },
  santander: {
    label: "Santander",
    badgeClass: "bg-red-500/15 text-red-400 border-red-500/30",
    bgHex: "#EC0000",
    fgHex: "#FFFFFF",
  },
  picpay: {
    label: "PicPay",
    badgeClass: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    bgHex: "#11C76F",
    fgHex: "#FFFFFF",
  },
  "99pay": {
    label: "99Pay",
    badgeClass: "bg-amber-400/15 text-amber-400 border-amber-400/30",
    bgHex: "#FFCC00",
    fgHex: "#111827",
  },
  nubank: {
    label: "Nubank",
    badgeClass: "bg-purple-500/15 text-purple-300 border-purple-500/30",
    bgHex: "#820AD1",
    fgHex: "#FFFFFF",
  },
  other: {
    label: "Outro",
    badgeClass: "bg-slate-500/15 text-slate-300 border-slate-500/30",
    bgHex: "#475569",
    fgHex: "#FFFFFF",
  },
};

export function InstitutionLogo({
  institution,
  size = "sm",
}: {
  institution: Institution;
  size?: "xs" | "sm" | "md";
}) {
  const cfg = INSTITUTION_STYLES[institution] ?? INSTITUTION_STYLES.other;
  const dim =
    size === "xs"
      ? "h-4 w-4 rounded-[5px]"
      : size === "md"
        ? "h-8 w-8 rounded-xl"
        : "h-5 w-5 rounded-md";

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center shadow-sm ${dim}`}
      style={{ backgroundColor: cfg.bgHex, color: cfg.fgHex }}
      aria-hidden="true"
    >
      {institution === "inter" && (
        <svg viewBox="0 0 24 24" className="h-[62%] w-[62%]" fill="none">
          <circle cx="12" cy="6.5" r="2.1" fill="currentColor" />
          <rect x="10.2" y="10.2" width="3.6" height="8.8" rx="1.8" fill="currentColor" />
        </svg>
      )}
      {institution === "santander" && (
        <svg viewBox="0 0 24 24" className="h-[65%] w-[65%]" fill="currentColor">
          <path d="M12.6 4.2c.2 1.8-.9 3-2 4.1-1 .9-1.8 1.8-1.5 3.2.2.8.8 1.4 1.5 1.8-.5-1.1-.1-2 .7-2.9.8-.9 1.6-1.9 1.5-3.4.9 1 1.4 2.2 1.2 3.5 1.1-.5 2.1.1 2.7 1 .9 1.5.5 3.8-.9 5.2-1.2 1.2-2.9 1.8-4.7 1.8-2.6 0-4.9-1.4-5.5-3.8-.6-2.4.6-4.7 2.5-6.2 1.6-1.2 3.7-2.2 4.5-4.3z" />
        </svg>
      )}
      {institution === "picpay" && (
        <svg viewBox="0 0 24 24" className="h-[62%] w-[62%]" fill="none">
          <path
            d="M7 18.5V6.5h5.2a4.3 4.3 0 0 1 0 8.6H9.8"
            stroke="currentColor"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
      {institution === "99pay" && (
        <svg viewBox="0 0 24 24" className="h-[72%] w-[72%]" fill="currentColor">
          <text
            x="12"
            y="16"
            textAnchor="middle"
            fontSize="12.5"
            fontWeight="900"
            fontFamily="system-ui, sans-serif"
          >
            99
          </text>
        </svg>
      )}
      {institution === "nubank" && (
        <svg viewBox="0 0 24 24" className="h-[64%] w-[64%]" fill="none">
          <path
            d="M6.5 17.5V10a3.5 3.5 0 0 1 7 0v7.5M10.5 17.5v-5a3.5 3.5 0 0 1 7 0v5"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      )}
      {institution === "other" && (
        <svg viewBox="0 0 24 24" className="h-[60%] w-[60%]" fill="none">
          <path
            d="M4 10h16M6 10v7M10 10v7M14 10v7M18 10v7M3 19h18M12 4l8 4H4l8-4z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </span>
  );
}

export function InstitutionBadge({
  institution,
  compact = false,
}: {
  institution: Institution;
  compact?: boolean;
}) {
  const cfg = INSTITUTION_STYLES[institution] ?? INSTITUTION_STYLES.other;
  if (compact) {
    return <InstitutionLogo institution={institution} size="sm" />;
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border py-0.5 pl-1 pr-2.5 text-xs font-semibold ${cfg.badgeClass}`}
    >
      <InstitutionLogo institution={institution} size="xs" />
      {cfg.label}
    </span>
  );
}
