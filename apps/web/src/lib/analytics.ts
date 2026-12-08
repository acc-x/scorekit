import posthog from "posthog-js";
import { captureAttribution } from "./attribution";

export const QUIZ_STARTED_EVENT = "quiz_started";
export const QUIZ_COMPLETED_EVENT = "quiz_completed";

const QUIZ_ATTEMPT_STORAGE_KEY = "scorekit_quiz_attempt_id";
const QUIZ_COMPLETED_ATTEMPT_STORAGE_KEY = "scorekit_quiz_completed_attempt_id";

let posthogInitialised = false;
let currentQuizAttemptId: string | undefined;

function posthogProjectKey(): string | undefined {
  return process.env.NEXT_PUBLIC_POSTHOG_PROJECT_KEY;
}

function initPostHog(): boolean {
  if (typeof window === "undefined") return false;
  const key = posthogProjectKey();
  if (!key) return false;
  if (posthogInitialised) return true;

  try {
    posthog.init(key, {
      api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://eu.i.posthog.com",
      persistence: "memory",
      autocapture: false,
      capture_pageview: false,
      capture_pageleave: false,
      disable_session_recording: true,
      disable_surveys: true,
      disable_external_dependency_loading: true,
      save_referrer: false,
      save_campaign_params: false,
      person_profiles: "never",
      request_batching: false,
    });
    posthogInitialised = true;
    return true;
  } catch {
    return false;
  }
}

function captureQuizEvent(eventName: string, properties: Record<string, unknown>): boolean {
  if (!initPostHog()) return false;
  try {
    posthog.capture(eventName, {
      ...captureAttribution(),
      ...properties,
    });
    return true;
  } catch {
    return false;
  }
}

function newQuizAttemptId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `quiz_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

function readSessionValue(key: string): string | undefined {
  try {
    return sessionStorage.getItem(key) ?? undefined;
  } catch {
    return undefined;
  }
}

function writeSessionValue(key: string, value: string) {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    // Analytics identity must never block the quiz.
  }
}

function readQuizAttemptId(): string | undefined {
  return readSessionValue(QUIZ_ATTEMPT_STORAGE_KEY) ?? currentQuizAttemptId;
}

export function captureQuizStarted(templateId: string): boolean {
  if (typeof window === "undefined" || !posthogProjectKey()) return false;

  // Every entry into the first question is a new attempt: quiz answers are not
  // persisted across a reload or remount, so an abandoned attempt cannot resume.
  currentQuizAttemptId = newQuizAttemptId();
  writeSessionValue(QUIZ_ATTEMPT_STORAGE_KEY, currentQuizAttemptId);

  return captureQuizEvent(QUIZ_STARTED_EVENT, {
    template_id: templateId,
    quiz_attempt_id: currentQuizAttemptId,
  });
}

export function captureQuizCompleted(templateId: string): boolean {
  const quizAttemptId = readQuizAttemptId();
  if (quizAttemptId && readSessionValue(QUIZ_COMPLETED_ATTEMPT_STORAGE_KEY) === quizAttemptId) {
    return false;
  }

  const captured = captureQuizEvent(QUIZ_COMPLETED_EVENT, {
    template_id: templateId,
    ...(quizAttemptId ? { quiz_attempt_id: quizAttemptId } : {}),
  });
  if (captured && quizAttemptId) {
    writeSessionValue(QUIZ_COMPLETED_ATTEMPT_STORAGE_KEY, quizAttemptId);
  }
  return captured;
}
