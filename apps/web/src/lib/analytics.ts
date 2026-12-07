import posthog from "posthog-js";
import { captureAttribution } from "./attribution";

export const QUIZ_STARTED_EVENT = "quiz_started";
export const QUIZ_COMPLETED_EVENT = "quiz_completed";

const QUIZ_STARTED_STORAGE_KEY = "scorekit_quiz_started";

let posthogInitialised = false;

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

export function captureQuizStarted(templateId: string): boolean {
  if (typeof window === "undefined" || !posthogProjectKey()) return false;
  try {
    if (sessionStorage.getItem(QUIZ_STARTED_STORAGE_KEY)) return false;
    sessionStorage.setItem(QUIZ_STARTED_STORAGE_KEY, new Date().toISOString());
  } catch {
    // If storage is unavailable, still prefer a duplicate start over no start.
  }
  return captureQuizEvent(QUIZ_STARTED_EVENT, { template_id: templateId });
}

export function captureQuizCompleted(templateId: string): boolean {
  const captured = captureQuizEvent(QUIZ_COMPLETED_EVENT, { template_id: templateId });
  if (captured) {
    try {
      sessionStorage.removeItem(QUIZ_STARTED_STORAGE_KEY);
    } catch {
      // Completion was captured; cleanup is best-effort.
    }
  }
  return captured;
}
