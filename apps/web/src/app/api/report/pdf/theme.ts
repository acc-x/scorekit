import { getActiveTemplateContent } from "@/lib/active-template";

export type PdfTheme = {
  colors: {
    pageBg: string;
    headerBg: string;
    headerText: string;
    footerBg: string;
    footerLink: string;
    accent: string;
    accentText: string;
    accentTextOnDark: string;
    action: string;
    actionText: string;
    text: string;
    mutedText: string;
    border: string;
    surface: string;
    scoreLow: string;
    scoreMedium: string;
    scoreHigh: string;
  };
  logo?: {
    src?: string;
    width?: number;
    height?: number;
  };
  typography?: {
    displayFont?: string;
    bodyFont?: string;
  };
};

const defaultColors = {
  primary: "#4f46e5",
  secondary: "#0f172a",
  accent: "#22c55e",
  text: "#111827",
  mutedText: "#6b7280",
  background: "#ffffff",
  surface: "#f9fafb",
} as const;

export function buildPdfTheme(): PdfTheme {
  const brand = getActiveTemplateContent().brand;
  const colors = brand?.colors ?? defaultColors;
  const headerBg = colors.secondary ?? colors.primary;
  const headerText = "#e5e7eb";
  const rawLogoSrc = brand?.logo?.dark ?? brand?.logo?.light;
  const logoSrc = rawLogoSrc?.replace(/\.svg$/i, ".png");

  return {
    colors: {
      pageBg: colors.background,
      headerBg,
      headerText,
      footerBg: headerBg,
      footerLink: headerText,
      accent: colors.accent ?? colors.primary,
      accentText: colors.text,
      accentTextOnDark: headerText,
      action: colors.primary,
      actionText: "#ffffff",
      text: colors.text,
      mutedText: colors.mutedText,
      border: "#e5e7eb",
      surface: colors.surface,
      scoreLow: "#ef4444",
      scoreMedium: colors.primary,
      scoreHigh: "#10b981",
      ...brand?.pdfColors,
    },
    logo: {
      src: logoSrc,
    },
    typography: brand?.typography,
  };
}
