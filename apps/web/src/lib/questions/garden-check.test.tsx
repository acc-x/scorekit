import { render, screen } from "@testing-library/react";
import PDFDocument from "pdfkit";
import { afterEach, expect, it, vi } from "vitest";

// Extend the two data sources in this test only. Selection, validation,
// scoring and both report renderers run unchanged.
vi.mock("@scorekit/core", async (importOriginal) => {
  const core = await importOriginal<typeof import("@scorekit/core")>();
  const { gardenCheckContent } = await import("@/test/garden-check/content");
  return { ...core, templates: { ...core.templates, "garden-check": gardenCheckContent } };
});
vi.mock("./registry", async (importOriginal) => {
  const { questionSets } = await importOriginal<typeof import("./registry")>();
  const gardenCheck = await import("@/test/garden-check/questions");
  return { questionSets: { ...questionSets, "garden-check": gardenCheck } };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("scores a third template and renders its headings and answers on the web and in a PDF", async () => {
  vi.stubEnv("SCOREKIT_TEMPLATE_ID", "garden-check");
  vi.stubEnv("NEXT_PUBLIC_SCOREKIT_TEMPLATE_ID", "garden-check");
  const { getActiveTemplateContent } = await import("../active-template");
  const { calculateScore, questions } = await import("./index");
  const { ReportView } = await import("@/app/report/[id]/ReportView");
  const { renderPdf } = await import("@/app/api/report/pdf/route");

  const content = getActiveTemplateContent();
  const { default: Home } = await import("@/app/page");
  const landing = render(<Home />);
  expect(screen.getByRole("heading", { name: "Ready to start Garden check?" })).toBeInTheDocument();
  expect(landing.container).not.toHaveTextContent(/AI readiness|Accelerator-X/i);
  landing.unmount();
  expect(questions).toHaveLength(3);
  const scores = { watering: 2, growth: 5 };
  const report = {
    token: "garden-report",
    createdAt: "2026-01-01T00:00:00.000Z",
    templateId: content.meta.templateId,
    templateVersion: content.meta.version,
    lead: {
      name: "Test Gardener", company: "Garden", email: "garden@example.org",
      role: "Member", website: "https://example.org",
    },
    answers: { ...scores, recent: "Basil" },
    result: calculateScore(scores),
  };
  expect(report.result).toEqual({
    total: 7, max: 10, percentage: 70, band: "Flourishing", pillarScores: { care: 3.5 },
  });
  render(<ReportView token={report.token} initialReport={report} content={content} />);
  expect(screen.getByRole("heading", { name: "Your gardening habits" })).toBeInTheDocument();

  const text = vi.spyOn(PDFDocument.prototype, "text");
  const pdf = await renderPdf(report);
  expect(pdf.subarray(0, 4).toString()).toBe("%PDF");
  const labels = text.mock.calls.map(([label]) => label);
  expect(labels).toContain("GARDEN SCORE");
  expect(labels).not.toContain("Discuss your results");
  expect(screen.queryByText(/Your Strongest Area/)).toBeNull();
  for (const label of [
    "Clover Club garden report", "Your garden is flourishing", "70%",
    "I water on a fixed day", "I show others how to log growth", "Basil",
  ]) {
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(labels).toContain(label);
  }
});
