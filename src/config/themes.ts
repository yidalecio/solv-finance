export type ThemePreset =
  | "obsidian"
  | "paper"
  | "kawaii"
  | "rubronegro"
  | "violeta"
  | "oceano";

export interface ThemeMeta {
  id: ThemePreset;
  name: string;
  tagline: string;
  isLight: boolean;
  previewBg: string;
  previewSurface: string;
  previewAccent: string;
  previewSecondary: string;
  accentIcon?: string;
}

export const THEME_PRESETS: ThemeMeta[] = [
  {
    id: "obsidian",
    name: "Obsidian",
    tagline: "Fintech dark clássico",
    isLight: false,
    previewBg: "#090B0E",
    previewSurface: "#12161D",
    previewAccent: "#10B981",
    previewSecondary: "#F43F5E",
  },
  {
    id: "paper",
    name: "Paper",
    tagline: "Claro minimalista",
    isLight: true,
    previewBg: "#F6F7F5",
    previewSurface: "#FFFFFF",
    previewAccent: "#059669",
    previewSecondary: "#E11D48",
  },
  {
    id: "kawaii",
    name: "Kawaii",
    tagline: "Pastel rosé & fofo",
    isLight: true,
    previewBg: "#FFF4F8",
    previewSurface: "#FFFFFF",
    previewAccent: "#EC4899",
    previewSecondary: "#FB7185",
    accentIcon: "🎀",
  },
  {
    id: "rubronegro",
    name: "Rubro-Negro",
    tagline: "Preto carbono & vermelho",
    isLight: false,
    previewBg: "#0A0A0C",
    previewSurface: "#161214",
    previewAccent: "#EF4444",
    previewSecondary: "#F59E0B",
    accentIcon: "🔴⚫",
  },
  {
    id: "violeta",
    name: "Violeta",
    tagline: "Roxo neon moderno",
    isLight: false,
    previewBg: "#0D0A14",
    previewSurface: "#171224",
    previewAccent: "#A855F7",
    previewSecondary: "#EC4899",
  },
  {
    id: "oceano",
    name: "Oceano",
    tagline: "Azul profundo & ciano",
    isLight: false,
    previewBg: "#07111A",
    previewSurface: "#0E1C2A",
    previewAccent: "#06B6D4",
    previewSecondary: "#38BDF8",
  },
];

export function isLightTheme(preset: ThemePreset): boolean {
  return preset === "paper" || preset === "kawaii";
}
