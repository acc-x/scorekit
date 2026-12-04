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
