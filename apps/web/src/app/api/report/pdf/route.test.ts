import PDFDocument from "pdfkit";
import { aiReadinessContent } from "@scorekit/core";
import { describe, expect, it, vi } from "vitest";

import type { ReportRecord } from "@/lib/report-store/types";

import reportFixture from "../../../../../test-fixtures/report.json";
import { POST, renderPdf } from "./route";

describe("POST /api/report/pdf", () => {
  it("returns a PDF", async () => {
    const token = "test-token";

    const report: ReportRecord = {
      token,
      createdAt: new Date("2025-01-01T00:00:00.000Z").toISOString(),
      templateId: "ai-readiness",
      templateVersion: "1.0.0",
      answers: {},
      lead: {
        email: "jane@company.com",
        name: "Jane",
        company: "Company",
        role: "CEO",
        website: "https://company.com",
      },
      result: {
        total: 10,
        max: 20,
        percentage: 50,
        pillarScores: {
          leadership: 2.5,
          data: 3.0,
        },
        band: "Starting",
      },
    };

    const req = new Request("http://localhost/api/report/pdf", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token, report }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");

    const bytes = new Uint8Array(await res.arrayBuffer());
    const header = String.fromCharCode(...bytes.slice(0, 4));
    expect(header).toBe("%PDF");
  });
});

async function renderSnapshot(pillarScores: Record<string, number>) {
  const text = vi.spyOn(PDFDocument.prototype, "text");
  const link = vi.spyOn(PDFDocument.prototype, "link");
  const addPage = vi.spyOn(PDFDocument.prototype, "addPage");

  try {
    await renderPdf({
      ...reportFixture,
      result: { ...reportFixture.result, pillarScores },
    });
    const secondPage = addPage.mock.invocationCallOrder[1];
    return {
      text: text.mock.calls.filter((_, i) => text.mock.invocationCallOrder[i] < secondPage).map(([value]) => value),
      links: link.mock.calls.filter((_, i) => link.mock.invocationCallOrder[i] < secondPage).map(([, , , , url]) => url),
    };
  } finally {
    text.mockRestore();
    link.mockRestore();
    addPage.mockRestore();
  }
}

describe("Executive snapshot", () => {
  it("puts the score, ranked areas, first action and booking link on page one", async () => {
    const snapshot = await renderSnapshot(reportFixture.result.pillarScores);
    expect(snapshot.text).toEqual(expect.arrayContaining([
      "54%",
      "Level: Emerging",
      "WHAT YOUR SCORE MEANS",
      "HIGHEST SCORE",
      "Leadership & vision · 4.0/5",
      "LOWEST SCORE",
      "Data & infrastructure · 1.8/5",
      "Map your top 5 data sources and who can access them",
      "Discuss your results",
      aiReadinessContent.cta.buttonText,
    ]));
    expect(snapshot.links).toContain(aiReadinessContent.cta.url);
  });

  it("does not invent a unique priority when lowest scores tie or show zero for unscored areas", async () => {
    const snapshot = await renderSnapshot({ leadership: 2, data: 2, people: 3 });
    expect(snapshot.text).toContain("People & skills · 3.0/5");
    expect(snapshot.text).toContain("There’s no single lowest score. Use the recommendations on the next page to choose a place to start.");
    expect(snapshot.text).not.toContain("LOWEST SCORE");
    expect(snapshot.text).not.toContain("A PRACTICAL FIRST STEP");
    expect(snapshot.text).not.toContain("Process & operations");
    expect(snapshot.text).not.toContain("0.0/5");
  });
});

it("adds one linked closing bar and page number to every buffered page", async () => {
  const text = vi.spyOn(PDFDocument.prototype, "text");
  const link = vi.spyOn(PDFDocument.prototype, "link");
  const addPage = vi.spyOn(PDFDocument.prototype, "addPage");

  try {
    vi.stubEnv("NEXT_PUBLIC_BASE_PATH", "/quiz/aireadiness/");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://example.org/quiz/aireadiness/");
    await renderPdf(reportFixture);
    const pageCount = addPage.mock.calls.length;
    const reportLinks = link.mock.calls.filter(([, , , , url]) =>
      url === `https://example.org/quiz/aireadiness/report/${reportFixture.token}`,
    );
    expect(pageCount).toBeGreaterThan(2);
    expect(reportLinks).toHaveLength(pageCount);
    expect(reportLinks.every(([, , width]) => typeof width === "number" && Number.isFinite(width) && width > 0)).toBe(true);
    expect(text.mock.calls.filter(([value]) => value === "View full report online")).toHaveLength(pageCount);
    expect(text.mock.calls.map(([value]) => value)).toContain(`${pageCount} / ${pageCount}`);
  } finally {
    vi.unstubAllEnvs();
    text.mockRestore();
    link.mockRestore();
    addPage.mockRestore();
  }
});
