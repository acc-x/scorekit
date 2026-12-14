import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { NextRequest } from "next/server";
import PDFDocument from "pdfkit";
import { aiReadinessContent, aiCapabilityContent } from "@scorekit/core";
import readiness from "../../../../test-fixtures/report.json";
import capability from "../../../../test-fixtures/report-ai-capability.json";

const store = vi.hoisted(() => ({
  getReport: vi.fn(), getEmailDelivery: vi.fn(), claimEmailDelivery: vi.fn(),
  setEmailDelivery: vi.fn(), sendEmail: vi.fn(),
}));
vi.mock("@/lib/report-store", () => ({ getReportStore: () => store }));
vi.mock("@/lib/email-provider", () => ({ getEmailProvider: () => store }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const token = "f3ca71d0-238d-4bb0-945f-085189de602d";
const params = Promise.resolve({ id: token });
const request = (body: unknown = { token }) => new NextRequest("http://localhost/", {
  method: "POST", body: JSON.stringify(body),
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.resetAllMocks();
  vi.resetModules();
});

async function loadRoutes(id: string) {
  vi.stubEnv("SCOREKIT_DEMO", "");
  vi.stubEnv("SCOREKIT_TEMPLATE_ID", id);
  vi.stubEnv("NEXT_PUBLIC_SCOREKIT_TEMPLATE_ID", id);
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://example.test");
  store.getEmailDelivery.mockResolvedValue(null);
  store.claimEmailDelivery.mockResolvedValue(true);
  store.setEmailDelivery.mockResolvedValue(undefined);
  return {
    page: (await import("./page")).default,
    email: (await import("../../api/report/email/route")).POST,
    pdf: await import("../../api/report/pdf/route"),
  };
}

describe.each([
  { content: aiReadinessContent, fixture: readiness, other: capability, answer: "Fully integrated with business strategy" },
  { content: aiCapabilityContent, fixture: capability, other: readiness, answer: "I have a general sense but I'm often surprised by their limits" },
])("$content.meta.templateId report surfaces", ({ content, fixture, other, answer }) => {
  it("uses the same heading, score, band and answers on the page and attached PDF", async () => {
    const { page, email } = await loadRoutes(fixture.templateId);
    const report = { ...fixture, token, templateVersion: content.meta.version };
    store.getReport.mockResolvedValue(report);
    render(await page({ params }));
    expect(screen.getByText(content.meta.reportTitle!)).toBeVisible();
    expect(screen.getByText(report.result.band)).toBeVisible();
    expect(screen.getByText(answer)).toBeVisible();
    const text = vi.spyOn(PDFDocument.prototype, "text");
    expect((await email(request())).status).toBe(200);
    const message = store.sendEmail.mock.calls[0][0];
    expect(message.subject).toContain(content.meta.templateName);
    expect(message.htmlBody).toContain(report.result.band);
    expect(message.htmlBody).toContain(`${report.result.percentage}%`);
    expect(Buffer.from(message.attachments[0].content, "base64").subarray(0, 4).toString()).toBe("%PDF");
    expect(text.mock.calls.map(([value]) => value)).toEqual(expect.arrayContaining([
      content.meta.reportTitle, content.report?.pdfLabels?.overall, answer, `Level: ${report.result.band}`,
    ]));
  });

  it("withholds crossed instruments, unsupported versions and missing historical copy before email claims", async () => {
    const { page, email, pdf } = await loadRoutes(fixture.templateId);
    for (const invalid of [
      other, { ...fixture, templateVersion: "0.8.0" },
      { ...fixture, result: { ...fixture.result, band: "Retired band" } },
    ]) {
      const report = { ...invalid, token };
      store.getReport.mockResolvedValue(report);
      const element = await page({ params });
      expect(element.props).not.toHaveProperty("initialReport");
      const view = render(element);
      expect(screen.getByRole("alert")).toHaveTextContent("This report version is unavailable");
      expect(screen.queryByText(report.lead.name)).toBeNull();
      view.unmount();
      expect((await email(request())).status).toBe(409);
      expect((await pdf.POST(request({ token, report }))).status).toBe(409);
      await expect(pdf.renderPdf(report)).rejects.toThrow("This report version is unavailable");
    }
    expect(store.claimEmailDelivery).not.toHaveBeenCalled();
    expect(store.sendEmail).not.toHaveBeenCalled();
  });
});

it("shows only stored numbers for ambiguous readiness history, without rendering or sending a PDF", async () => {
  const { page, email, pdf } = await loadRoutes("ai-readiness");
  const report = {
    ...readiness, token, templateVersion: undefined, createdAt: "2026-03-20T10:00:00.000Z",
    answers: { ...readiness.answers, "process-2": 5 },
    result: {
      ...readiness.result, total: 67, percentage: 56, band: "Emerging",
      pillarScores: { ...readiness.result.pillarScores, process: 3.4 },
    },
  };
  store.getReport.mockResolvedValue(report);
  const element = await page({ params });
  expect(element.props).not.toHaveProperty("initialReport");
  const view = render(element);
  expect(screen.getByRole("heading", { name: "Saved scores from an earlier assessment" })).toBeVisible();
  expect(screen.getByText("56%")).toBeVisible();
  expect(screen.getByText("67 / 120")).toBeVisible();
  expect(screen.getByText("process")).toBeVisible();
  expect(screen.getByText("3.4 / 5")).toBeVisible();
  expect(view.container).not.toHaveTextContent(/Formal governance|Emerging|Sarah Mitchell|Apex Consulting/);
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.queryByRole("link")).toBeNull();
  expect((await email(request())).status).toBe(409);
  const draw = vi.spyOn(PDFDocument.prototype, "text");
  expect((await pdf.POST(request({ token, report }))).status).toBe(409);
  expect(draw).not.toHaveBeenCalled();
  expect(store.claimEmailDelivery).not.toHaveBeenCalled();
  expect(store.sendEmail).not.toHaveBeenCalled();
});

it("withholds the saved scores on a different instrument", async () => {
  const { page } = await loadRoutes("ai-capability");
  store.getReport.mockResolvedValue({ ...readiness, token, templateVersion: undefined });
  render(await page({ params }));
  expect(screen.getByRole("alert")).toHaveTextContent("This report version is unavailable");
  expect(screen.queryByText(`${readiness.result.percentage}%`)).toBeNull();
});

it("distinguishes an expired link from a storage outage", async () => {
  const { page, email } = await loadRoutes("ai-readiness");
  store.getReport.mockResolvedValue(null);
  const view = render(await page({ params }));
  expect(await screen.findByText(/link isn['’]t valid/i)).toBeVisible();
  expect((await email(request())).status).toBe(404);
  view.unmount();
  store.getReport.mockRejectedValue(new Error("synthetic outage"));
  render(await page({ params }));
  expect(screen.getByRole("alert")).toHaveTextContent("Report temporarily unavailable");
  expect((await email(request())).status).toBe(503);
  expect(store.claimEmailDelivery).not.toHaveBeenCalled();
});
