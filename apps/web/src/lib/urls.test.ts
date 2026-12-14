import { afterEach, expect, it, vi } from "vitest";
import { assetUrl, basePath, publicReportUrl, reportApiPath, reportPath } from "./urls";

afterEach(() => vi.unstubAllEnvs());

it.each([
  [undefined, ""],
  ["/", ""],
  ["/quiz/aireadiness", "/quiz/aireadiness"],
  ["/quiz/aireadiness/", "/quiz/aireadiness"],
])("applies the deployment path once with NEXT_PUBLIC_BASE_PATH=%s", (configured, prefix) => {
  vi.stubEnv("NEXT_PUBLIC_BASE_PATH", configured);
  vi.stubEnv("NEXT_PUBLIC_APP_URL", `https://example.org${prefix}/`);
  expect(basePath()).toBe(prefix);
  for (const endpoint of ["create", "email", "pdf"] as const) {
    expect(reportApiPath(endpoint)).toBe(`${prefix}/api/report/${endpoint}`);
  }
  for (const asset of ["/logos/brand.svg", "/favicons/icon.png"]) {
    expect(assetUrl(asset)).toBe(`${prefix}${asset}`);
    expect(assetUrl(`${prefix}${asset}`)).toBe(`${prefix}${asset}`);
  }
  expect(assetUrl("https://cdn.example.org/logo.png")).toBe("https://cdn.example.org/logo.png");
  expect(reportPath("qa")).toBe("/report/qa");
  expect(publicReportUrl("qa")).toBe(`https://example.org${prefix}/report/qa`);
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
  expect(publicReportUrl("qa", "http://localhost:3100")).toBe(`http://localhost:3100${prefix}/report/qa`);
  expect(() => publicReportUrl("qa")).toThrow("not configured");
});

it("keeps API requests on the current origin", () => {
  vi.stubEnv("NEXT_PUBLIC_BASE_PATH", "//elsewhere.example");
  expect(() => reportApiPath("create")).toThrow("NEXT_PUBLIC_BASE_PATH");
});

it("rejects credentials or query strings in the public URL", () => {
  for (const url of ["https://user:password@example.org", "https://example.org/path?key=value"]) {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", url);
    expect(() => publicReportUrl("qa")).toThrow("NEXT_PUBLIC_APP_URL");
  }
});
