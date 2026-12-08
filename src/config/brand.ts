const appName = process.env.NEXT_PUBLIC_APP_NAME || "Solv";
const appShortName =
  process.env.NEXT_PUBLIC_APP_SHORT_NAME || process.env.NEXT_PUBLIC_APP_NAME || "Solv";

export const BRAND = {
  name: appName,
  shortName: appShortName,
  monogram: appShortName.slice(0, 1).toUpperCase(),
  repoName: "solv-finance",
  tagline: "Gestão financeira pessoal e metas compartilhadas em tempo real.",
  themeColor: "#0B0E11",
  backgroundColor: "#0B0E11",
  accentColor: "#10B981",
  version: "0.1.0",
} as const;
