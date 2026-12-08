import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("captures quiz start with an attempt ID, UTM and direct-referrer attribution", () => {
    window.history.replaceState(
      {},
      "",
      "/?utm_source=linkedin&utm_medium=social&utm_campaign=capability_launch&utm_content=post-a&utm_term=ai"
    );

    expect(captureQuizStarted("ai-readiness")).toBe(true);

    expect(posthogMock.capture).toHaveBeenCalledTimes(1);
    expect(posthogMock.capture).toHaveBeenCalledWith(QUIZ_STARTED_EVENT, {
      template_id: "ai-readiness",
      quiz_attempt_id: expect.any(String),
      utm_source: "linkedin",
      utm_medium: "social",
      utm_campaign: "capability_launch",
      utm_content: "post-a",
      utm_term: "ai",
      referrer_source: "direct",
    });
  });

  it("treats a restarted quiz as a new attempt", () => {
    captureQuizStarted("ai-readiness");
    const firstAttemptId = posthogMock.capture.mock.calls[0][1].quiz_attempt_id;

    captureQuizStarted("ai-readiness");
    const secondAttemptId = posthogMock.capture.mock.calls[1][1].quiz_attempt_id;

    expect(posthogMock.capture).toHaveBeenCalledTimes(2);
    expect(secondAttemptId).not.toBe(firstAttemptId);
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

  it("keeps explicit direct attribution after a same-app reload", () => {
    const referrerSpy = vi.spyOn(document, "referrer", "get").mockReturnValue("");
    captureAttribution();

    referrerSpy.mockReturnValue("http://127.0.0.1:3000/email");
    captureAttribution();
    captureQuizStarted("ai-readiness");

    const properties = posthogMock.capture.mock.calls[0][1];
    expect(properties.referrer_source).toBe("direct");
    expect(properties.referrer_url).toBeUndefined();
    expect(properties.referring_domain).toBeUndefined();
  });

  it("captures completion once with the same attempt ID and attribution", () => {
    window.history.replaceState({}, "", "/?utm_source=website&utm_medium=referral");
    captureQuizStarted("ai-readiness");
    const quizAttemptId = posthogMock.capture.mock.calls[0][1].quiz_attempt_id;
    posthogMock.capture.mockClear();

    expect(captureQuizCompleted("ai-readiness")).toBe(true);
    expect(posthogMock.capture).toHaveBeenCalledWith(
      QUIZ_COMPLETED_EVENT,
      expect.objectContaining({
        template_id: "ai-readiness",
        quiz_attempt_id: quizAttemptId,
        utm_source: "website",
        utm_medium: "referral",
      })
    );

    expect(captureQuizCompleted("ai-readiness")).toBe(false);
    expect(posthogMock.capture).toHaveBeenCalledTimes(1);
  });

  it("allows a later attempt to complete with a new attempt ID", () => {
    captureQuizStarted("ai-readiness");
    const firstAttemptId = posthogMock.capture.mock.calls[0][1].quiz_attempt_id;
    captureQuizCompleted("ai-readiness");

    captureQuizStarted("ai-readiness");
    const secondAttemptId = posthogMock.capture.mock.calls[2][1].quiz_attempt_id;
    expect(captureQuizCompleted("ai-readiness")).toBe(true);

    expect(secondAttemptId).not.toBe(firstAttemptId);
    expect(posthogMock.capture).toHaveBeenLastCalledWith(
      QUIZ_COMPLETED_EVENT,
      expect.objectContaining({ quiz_attempt_id: secondAttemptId })
    );
  });

  it("does not capture without a configured public project key", () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROJECT_KEY", "");

    expect(captureQuizStarted("ai-readiness")).toBe(false);
    expect(captureQuizCompleted("ai-readiness")).toBe(false);
    expect(posthogMock.capture).not.toHaveBeenCalled();
  });
});
