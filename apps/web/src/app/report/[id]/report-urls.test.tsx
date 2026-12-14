import { afterEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { aiReadinessContent } from "@scorekit/core";
import report from "../../../../test-fixtures/report.json";
import { ReportView } from "./ReportView";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it.each(["", "/quiz/aireadiness"])("uses %s for retry and download", async (prefix) => {
  vi.stubEnv("NEXT_PUBLIC_BASE_PATH", prefix);
  const fetchMock = vi.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ status: "accepted" }) })
    .mockRejectedValueOnce(new TypeError("Offline"));
  vi.stubGlobal("fetch", fetchMock);
  render(
    <ReportView
      token={report.token}
      initialReport={report}
      content={aiReadinessContent}
      delivery={{ status: "failed", updatedAt: report.createdAt }}
    />,
  );

  fireEvent.click(screen.getByRole("button", { name: "Retry report email" }));
  await screen.findByText(/provider has accepted/);
  fireEvent.click(screen.getByRole("button", { name: "Download PDF report" }));
  await screen.findByRole("alert");
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
    `${prefix}/api/report/email`,
    `${prefix}/api/report/pdf`,
  ]);
});
