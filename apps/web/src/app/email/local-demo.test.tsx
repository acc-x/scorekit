import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { LocalDemo } from "@/components/LocalDemo";
import QuizPage from "../quiz/page";
import EmailPage from "./page";
import { ReportView } from "../report/[id]/ReportView";
import { getActiveTemplateContent } from "@/lib/active-template";

const push = vi.hoisted(() => vi.fn());
const analytics = vi.hoisted(() => ({ captureQuizStarted: vi.fn(), captureQuizCompleted: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/lib/analytics", () => analytics);

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

it("skips contact collection, tracking and outbound delivery even with integrations enabled", async () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROJECT_KEY", "synthetic");
  vi.stubEnv("NEXT_PUBLIC_WEBHOOK_URL", "https://example.invalid/lead");
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true, json: async () => ({ token: "demo-token", report: { token: "demo-token" } }),
  });
  vi.stubGlobal("fetch", fetchMock);
  const writes = vi.spyOn(localStorage, "setItem");
  Element.prototype.scrollTo = vi.fn();
  render(<LocalDemo><QuizPage /></LocalDemo>);
  fireEvent.click(screen.getByRole("button", { name: /Continue/ }));
  expect(analytics.captureQuizStarted).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: /Fill test data/ }));
  cleanup();
  render(<LocalDemo><EmailPage /></LocalDemo>);
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  fireEvent.click(await screen.findByRole("button", { name: "View demo report" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/report/demo-token"));
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(["/api/report/create"]);
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).not.toHaveProperty("lead");
  expect(JSON.parse(sessionStorage.getItem("scorekit_submission")!)).toEqual({
    payload: "local-demo", id: expect.any(String),
  });
  expect(analytics.captureQuizCompleted).not.toHaveBeenCalled();
  expect(writes).not.toHaveBeenCalled();
});

it("shows an expired demo after restart without a browser fallback", () => {
  const reads = vi.spyOn(localStorage, "getItem");
  render(<ReportView token="expired" demo initialReport={null} content={getActiveTemplateContent()} />);
  expect(screen.getByRole("heading", { name: /demo report has expired/ })).toBeInTheDocument();
  expect(reads).not.toHaveBeenCalled();
});
