import { beforeEach, describe, expect, it, vi } from "vitest";
import { captureAttribution } from "./attribution";
import {
  captureQuizCompleted,
  captureQuizStarted,
  QUIZ_COMPLETED_EVENT,
  QUIZ_STARTED_EVENT,
} from "./analytics";

const posthogMock = vi.hoisted(() => ({
  init: vi.fn(),
  capture: vi.fn(),
}));

vi.mock("posthog-js", () => ({ default: posthogMock }));

describe("quiz analytics", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROJECT_KEY", "phc_test");
    window.history.replaceState({}, "", "/");
  });

  it("captures quiz start once per attempt with UTM and direct-referrer attribution", () => {
    window.history.replaceState(
      {},
      "",
      "/?utm_source=linkedin&utm_medium=social&utm_campaign=capability_launch&utm_content=post-a&utm_term=ai"
    );

    expect(captureQuizStarted("ai-readiness")).toBe(true);
    expect(captureQuizStarted("ai-readiness")).toBe(false);

    expect(posthogMock.capture).toHaveBeenCalledTimes(1);
    expect(posthogMock.capture).toHaveBeenCalledWith(QUIZ_STARTED_EVENT, {
      template_id: "ai-readiness",
      utm_source: "linkedin",
      utm_medium: "social",
      utm_campaign: "capability_launch",
      utm_content: "post-a",
      utm_term: "ai",
      referrer_source: "direct",
    });
  });

  it("keeps first-touch UTM attribution after navigating into the quiz", () => {
    window.history.replaceState({}, "", "/?utm_source=newsletter&utm_campaign=weekly_dispatch");
    captureAttribution();

    window.history.replaceState({}, "", "/quiz");
    captureQuizStarted("ai-capability");

    expect(posthogMock.capture).toHaveBeenCalledWith(
      QUIZ_STARTED_EVENT,
      expect.objectContaining({
        utm_source: "newsletter",
        utm_campaign: "weekly_dispatch",
      })
    );
  });

  it("does not overwrite first-touch UTM attribution with a later campaign", () => {
    window.history.replaceState({}, "", "/?utm_source=newsletter&utm_campaign=weekly_dispatch");
    captureAttribution();

    window.history.replaceState({}, "", "/?utm_source=linkedin&utm_campaign=capability_launch");
    captureAttribution();
    captureQuizStarted("ai-readiness");

    expect(posthogMock.capture).toHaveBeenCalledWith(
      QUIZ_STARTED_EVENT,
      expect.objectContaining({
        utm_source: "newsletter",
        utm_campaign: "weekly_dispatch",
      })
    );
  });

  it("captures quiz completion with attribution and allows a later attempt to start again", () => {
    window.history.replaceState({}, "", "/?utm_source=website&utm_medium=referral");
    captureQuizStarted("ai-readiness");
    posthogMock.capture.mockClear();

    expect(captureQuizCompleted("ai-readiness")).toBe(true);
    expect(posthogMock.capture).toHaveBeenCalledWith(
      QUIZ_COMPLETED_EVENT,
      expect.objectContaining({
        template_id: "ai-readiness",
        utm_source: "website",
        utm_medium: "referral",
      })
    );

    expect(captureQuizStarted("ai-readiness")).toBe(true);
  });

  it("does not capture without a configured public project key", () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROJECT_KEY", "");

    expect(captureQuizStarted("ai-readiness")).toBe(false);
    expect(captureQuizCompleted("ai-readiness")).toBe(false);
    expect(posthogMock.capture).not.toHaveBeenCalled();
  });
});
