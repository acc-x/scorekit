import { afterEach, describe, expect, it, vi } from "vitest";
import { aiReadinessContent } from "@scorekit/core";

import { getActiveTemplateContent } from "@/lib/active-template";
import { buildPdfTheme } from "./theme";

vi.mock("@/lib/active-template", { spy: true });

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});

describe("PDF logo", () => {
  it.each(["ai-readiness", "ai-capability"])("uses the dark-surface wordmark for %s", (templateId) => {
    vi.stubEnv("SCOREKIT_TEMPLATE_ID", templateId);
    vi.stubEnv("NEXT_PUBLIC_SCOREKIT_TEMPLATE_ID", templateId);

    expect(buildPdfTheme().logo?.src).toBe("/logos/accelerator-x-on-dark.png");
  });

  it("falls back to the light-surface logo when no dark-surface logo is configured", () => {
    const brand = aiReadinessContent.brand!;
    vi.mocked(getActiveTemplateContent).mockReturnValue({
      ...aiReadinessContent,
      brand: { ...brand, logo: { light: "/logos/custom.svg" } },
    });

    expect(buildPdfTheme().logo?.src).toBe("/logos/custom.png");
  });
});

describe("AX PDF colours", () => {
  const luminance = (hex: string) => {
    const rgb = [1, 3, 5].map((i) => {
      const value = parseInt(hex.slice(i, i + 2), 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  };

  const contrast = (a: string, b: string) => {
    const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
    return (high + 0.05) / (low + 0.05);
  };

  it.each(["ai-readiness", "ai-capability"])("meets AA for small button, link and overline text in %s", (templateId) => {
    vi.stubEnv("SCOREKIT_TEMPLATE_ID", templateId);
    vi.stubEnv("NEXT_PUBLIC_SCOREKIT_TEMPLATE_ID", templateId);

    const c = buildPdfTheme().colors;
    expect(contrast(c.action, c.actionText)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.footerBg, c.footerLink)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.pageBg, c.accentText)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.surface, c.accentText)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.headerBg, c.accentTextOnDark)).toBeGreaterThanOrEqual(4.5);
  });
});
