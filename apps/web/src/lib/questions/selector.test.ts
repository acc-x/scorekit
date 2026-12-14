import { afterEach, describe, expect, it, vi } from "vitest";

describe("quiz template selection", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("treats an empty public selector as unset, just like the server", async () => {
    vi.stubEnv("NEXT_PUBLIC_SCOREKIT_TEMPLATE_ID", "");
    const { ACTIVE_TEMPLATE_ID } = await import("./index");
    expect(ACTIVE_TEMPLATE_ID).toBe("ai-readiness");
  });

  it.each(["missing", "constructor", "garden-check"])("rejects %s instead of using readiness questions", async (id) => {
    vi.stubEnv("NEXT_PUBLIC_SCOREKIT_TEMPLATE_ID", id);
    await expect(import("./index")).rejects.toThrow(/Unknown NEXT_PUBLIC_SCOREKIT_TEMPLATE_ID/);
  });
});
