import { afterEach, expect, it, vi } from "vitest";
import { gardenCheckContent } from "@/test/garden-check/content";
import { getActiveTemplateContent } from "@/lib/active-template";
import RootLayout from "./layout";

vi.mock("@/lib/active-template", () => ({ getActiveTemplateContent: vi.fn() }));
vi.mock("next/font/local", () => ({
  default: (options: { variable: string, preload: boolean }) => {
    if (options.preload !== false) throw new Error("Neutral templates must not preload brand fonts");
    return { variable: options.variable };
  },
}));

afterEach(() => vi.clearAllMocks());

it("keeps unbranded templates on system fonts", async () => {
  vi.mocked(getActiveTemplateContent).mockReturnValue(gardenCheckContent);
  const html = await RootLayout({ children: null });
  expect(html.props.className).toBeUndefined();
});

it("opts into each supported role independently and ignores unknown names", async () => {
  vi.mocked(getActiveTemplateContent).mockReturnValue({
    ...gardenCheckContent,
    brand: {
      ...gardenCheckContent.brand!,
      typography: { displayFont: "Other", bodyFont: "Inter" },
    },
  });
  const html = await RootLayout({ children: null });
  expect(html.props.className).toBe("--font-inter");
});
