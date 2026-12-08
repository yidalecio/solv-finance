import type { Institution } from "@/types/finance";

const INSTITUTION_STYLES: Record<
  Institution,
  { label: string; badgeClass: string; dotClass: string }
> = {
  inter: {
    label: "Inter",
    badgeClass: "bg-orange-500/15 text-orange-400 border-orange-500/30",
    dotClass: "bg-orange-400",
  },
  santander: {
    label: "Santander",
    badgeClass: "bg-red-500/15 text-red-400 border-red-500/30",
    dotClass: "bg-red-400",
  },
  picpay: {
    label: "PicPay",
    badgeClass: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    dotClass: "bg-emerald-400",
  },
  "99pay": {
    label: "99Pay",
    badgeClass: "bg-amber-500/15 text-amber-400 border-amber-500/30",
    dotClass: "bg-amber-400",
  },
  nubank: {
    label: "Nubank",
    badgeClass: "bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30",
    dotClass: "bg-fuchsia-400",
  },
  other: {
    label: "Outro",
    badgeClass: "bg-slate-500/15 text-slate-300 border-slate-500/30",
    dotClass: "bg-slate-400",
  },
};

export function InstitutionBadge({ institution }: { institution: Institution }) {
  const cfg = INSTITUTION_STYLES[institution] ?? INSTITUTION_STYLES.other;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${cfg.badgeClass}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dotClass}`} />
      {cfg.label}
    </span>
  );
}
