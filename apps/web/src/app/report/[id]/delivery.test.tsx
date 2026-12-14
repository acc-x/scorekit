import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { aiReadinessContent } from "@scorekit/core";
import report from "../../../../test-fixtures/report.json";
import { requestReportEmail } from "@/lib/report-email";
import { ReportView } from "./ReportView";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function show(token: string, stored?: "accepted" | "unknown" | "sending" | "failed") {
  return render(
    <ReportView
      token={token}
      initialReport={{ ...report, token }}
      content={aiReadinessContent}
      delivery={stored ? { status: stored, updatedAt: report.createdAt } : null}
    />,
  );
}

it("keeps the report usable through a slow send and a definite rejection, then retries once", async () => {
  const token = crypto.randomUUID();
  let settle!: (response: Response) => void;
  const fetchMock = vi.fn()
    .mockReturnValueOnce(new Promise<Response>((resolve) => { settle = resolve; }))
    .mockResolvedValueOnce(Response.json({ status: "accepted" }));
  vi.stubGlobal("fetch", fetchMock);
  const pending = requestReportEmail(token);
  show(token, "sending");
  expect(screen.getByRole("button", { name: "Download PDF report" })).toBeEnabled();
  expect(screen.getByRole("status")).toHaveTextContent("unconfirmed");
  expect(screen.queryByText("Retry report email")).not.toBeInTheDocument();
  await requestReportEmail(token);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  await act(async () => {
    settle(Response.json({ status: "failed" }, { status: 503 }));
    await pending;
  });
  fireEvent.click(screen.getByRole("button", { name: "Retry report email" }));
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("provider has accepted"));
  await requestReportEmail(token, true);
  cleanup();
  show(token, "accepted");
  expect(screen.queryByText("Retry report email")).not.toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it("never retries an interrupted request after remount", async () => {
  const token = crypto.randomUUID();
  const fetchMock = vi.fn().mockRejectedValue(new TypeError("offline"));
  vi.stubGlobal("fetch", fetchMock);
  await requestReportEmail(token);
  show(token);
  expect(screen.getByRole("status")).toHaveTextContent("unconfirmed");
  cleanup();
  show(token, "unknown");
  expect(screen.queryByText("Retry report email")).not.toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("never exposes a stale retry over a persisted acceptance", async () => {
  const token = crypto.randomUUID();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ status: "failed" }, { status: 503 })));
  await requestReportEmail(token);
  show(token, "accepted");
  expect(screen.getByRole("status")).toHaveTextContent("provider has accepted");
  expect(screen.queryByText("Retry report email")).not.toBeInTheDocument();
});
