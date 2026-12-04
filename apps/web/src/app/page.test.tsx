import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import Home from "./page";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("landing page assessment copy", () => {
  it.each([
    ["ai-readiness", "Ready to discover your AI readiness?"],
    ["ai-capability", "Ready to discover your AI capability?"],
  ])("uses the correct closing headline for %s", (templateId, headline) => {
    vi.stubEnv("SCOREKIT_TEMPLATE_ID", templateId);
    vi.stubEnv("NEXT_PUBLIC_SCOREKIT_TEMPLATE_ID", templateId);

    render(<Home />);

    expect(screen.getByRole("heading", { name: headline })).toBeInTheDocument();
  });
});
