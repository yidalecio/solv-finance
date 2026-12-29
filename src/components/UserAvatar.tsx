import React from "react";

export interface VectorAvatarDef {
  id: string;
  label: string;
  bg: string;
}

export const VECTOR_AVATARS: VectorAvatarDef[] = [
  { id: "svg:cyber-fox", label: "Raposa", bg: "linear-gradient(135deg, #FF7A00, #E11D48)" },
  { id: "svg:kawaii-cat", label: "Gatinho", bg: "linear-gradient(135deg, #F472B6, #EC4899)" },
  { id: "svg:flame-shield", label: "Rubro", bg: "linear-gradient(135deg, #EF4444, #18181B)" },
  { id: "svg:gem", label: "Diamante", bg: "linear-gradient(135deg, #06B6D4, #3B82F6)" },
  { id: "svg:astronaut", label: "Cosmos", bg: "linear-gradient(135deg, #6366F1, #A855F7)" },
  { id: "svg:crown", label: "Coroa", bg: "linear-gradient(135deg, #F59E0B, #D97706)" },
  { id: "svg:bear", label: "Urso", bg: "linear-gradient(135deg, #10B981, #059669)" },
  { id: "svg:rocket", label: "Foguete", bg: "linear-gradient(135deg, #0EA5E9, #10B981)" },
];

export function VectorAvatarSvg({ id }: { id: string }) {
  switch (id) {
    case "svg:cyber-fox":
      return (
        <svg viewBox="0 0 32 32" className="h-[68%] w-[68%]" fill="none">
          <path d="M6 7l6 5h8l6-5-2 13-8 6-8-6-2-13z" fill="#FFF7ED" />
          <path d="M6 7l6 5-3 4L6 7zm20 0l-6 5 3 4 3-9z" fill="#FDBA74" />
          <circle cx="12.5" cy="17" r="1.4" fill="#1E293B" />
          <circle cx="19.5" cy="17" r="1.4" fill="#1E293B" />
          <path d="M14.5 21.5l1.5 1.5 1.5-1.5h-3z" fill="#1E293B" />
        </svg>
      );
    case "svg:kawaii-cat":
      return (
        <svg viewBox="0 0 32 32" className="h-[70%] w-[70%]" fill="none">
          <path d="M7 9l4 4h10l4-4 1 11c0 4.5-4.5 7-10 7s-10-2.5-10-7L7 9z" fill="#FFF1F2" />
          <circle cx="12.5" cy="17.5" r="1.3" fill="#3B1228" />
          <circle cx="19.5" cy="17.5" r="1.3" fill="#3B1228" />
          <ellipse cx="16" cy="20" rx="1.4" ry="1" fill="#FB7185" />
          <path d="M19.5 8.5c1.5-1 3-.5 3.5.8-.5 1.2-2 1.7-3.5.7z" fill="#EC4899" />
          <circle cx="19" cy="9.3" r="1" fill="#F43F5E" />
        </svg>
      );
    case "svg:flame-shield":
      return (
        <svg viewBox="0 0 32 32" className="h-[66%] w-[66%]" fill="none">
          <path d="M16 4l10 4v7c0 6.5-4.3 11.2-10 13-5.7-1.8-10-6.5-10-13V8l10-4z" fill="#FFFFFF" fillOpacity="0.95" />
          <path d="M16 8.5c1.6 2.5 4 4.2 4 7.3a4 4 0 1 1-8 0c0-1.9.9-3.6 2.2-5 .2 1.2 1 1.9 1.8 2.2-.3-1.4 0-3 0-4.5z" fill="#DC2626" />
        </svg>
      );
    case "svg:gem":
      return (
        <svg viewBox="0 0 32 32" className="h-[66%] w-[66%]" fill="none">
          <path d="M9 8h14l4 6-11 12L5 14l4-6z" fill="#E0F2FE" />
          <path d="M5 14h22M12 8l-2 6 6 12 6-12-2-6" stroke="#0284C7" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      );
    case "svg:astronaut":
      return (
        <svg viewBox="0 0 32 32" className="h-[68%] w-[68%]" fill="none">
          <circle cx="16" cy="16" r="10" fill="#F8FAFC" />
          <rect x="9.5" y="11.5" width="13" height="8" rx="4" fill="#1E1B4B" />
          <circle cx="13.5" cy="15" r="1.2" fill="#38BDF8" />
          <circle cx="18.5" cy="15" r="1.2" fill="#38BDF8" />
        </svg>
      );
    case "svg:crown":
      return (
        <svg viewBox="0 0 32 32" className="h-[66%] w-[66%]" fill="none">
          <path d="M5 22L7 10l5.5 5L16 8l3.5 7L25 10l2 12H5z" fill="#FEF3C7" stroke="#FFFFFF" strokeWidth="1.4" strokeLinejoin="round" />
          <rect x="6" y="23.5" width="20" height="2.5" rx="1.25" fill="#FFFBEB" />
        </svg>
      );
    case "svg:bear":
      return (
        <svg viewBox="0 0 32 32" className="h-[68%] w-[68%]" fill="none">
          <circle cx="9.5" cy="10" r="3.2" fill="#ECFDF5" />
          <circle cx="22.5" cy="10" r="3.2" fill="#ECFDF5" />
          <circle cx="16" cy="17.5" r="8.5" fill="#FFFFFF" />
          <ellipse cx="16" cy="19.5" rx="3.4" ry="2.5" fill="#D1FAE5" />
          <circle cx="13" cy="15.5" r="1.2" fill="#064E3B" />
          <circle cx="19" cy="15.5" r="1.2" fill="#064E3B" />
          <circle cx="16" cy="18.8" r="1.1" fill="#064E3B" />
        </svg>
      );
    case "svg:rocket":
      return (
        <svg viewBox="0 0 32 32" className="h-[66%] w-[66%]" fill="none">
          <path d="M16 5c4.5 3.2 6.5 8 5.5 14l-5.5 3.5L10.5 19C9.5 13 11.5 8.2 16 5z" fill="#FFFFFF" />
          <circle cx="16" cy="13.5" r="2.2" fill="#0284C7" />
          <path d="M13 22.5l3 4.5 3-4.5" fill="#FDE047" />
        </svg>
      );
    default:
      return null;
  }
}

export function getInitials(name: string): string {
  const parts = (name || "S").trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function UserAvatar({
  fullName,
  avatarValue,
  size = "sm",
}: {
  fullName: string;
  avatarValue?: string;
  size?: "sm" | "md" | "lg";
}) {
  const dim =
    size === "lg"
      ? "h-14 w-14 text-base"
      : size === "md"
        ? "h-10 w-10 text-sm"
        : "h-7 w-7 text-xs";

  const val = (avatarValue || "").trim();

  if (val.startsWith("data:image/") || val.startsWith("http://") || val.startsWith("https://")) {
    return (
      <img
        src={val}
        alt={fullName}
        className={`${dim} shrink-0 rounded-full object-cover ring-2 ring-emeraldAccent/50`}
      />
    );
  }

  if (val.startsWith("svg:")) {
    const def = VECTOR_AVATARS.find((a) => a.id === val) ?? VECTOR_AVATARS[0];
    return (
      <span
        className={`${dim} inline-flex shrink-0 items-center justify-center rounded-full shadow-sm ring-2 ring-white/15`}
        style={{ background: def.bg }}
      >
        <VectorAvatarSvg id={def.id} />
      </span>
    );
  }

  // Monogram or legacy emoji
  const isMonogram = !val || val === "monogram" || val === "🙂";
  if (isMonogram) {
    return (
      <span
        className={`${dim} inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emeraldAccent to-coupleAccent font-extrabold text-slate-950 shadow-sm`}
      >
        {getInitials(fullName)}
      </span>
    );
  }

  return (
    <span
      className={`${dim} inline-flex shrink-0 items-center justify-center rounded-full bg-emeraldAccent/15 font-bold`}
    >
      {val}
    </span>
  );
}
