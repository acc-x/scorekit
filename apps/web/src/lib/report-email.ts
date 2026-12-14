"use client";

import { useSyncExternalStore } from "react";
import { reportApiPath } from "./urls";
import type { EmailDelivery } from "./report-store/types";

type Status = EmailDelivery["status"];
type Attempt = { token: string; endpoint: string; status: Status };

// Hand the gate's request to the next screen, even if it settles before that
// screen mounts. This tab keeps one status only. The server owns send claims.
let latest: Attempt | undefined;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function publish(attempt: Attempt) {
  latest = attempt;
  for (const listener of listeners) listener();
}

function emailEndpoint() {
  return reportApiPath("email");
}

function matchingAttempt(token: string, endpoint: string) {
  return latest?.token === token && latest.endpoint === endpoint ? latest : undefined;
}

export function useReportEmailStatus(token: string, stored?: Status) {
  const status = useSyncExternalStore(
    subscribe,
    () => matchingAttempt(token, emailEndpoint())?.status,
    () => undefined,
  );
  // A stale response must never unlock a retry over a terminal server state.
  return stored === "accepted" || stored === "unknown" ? stored : status ?? stored;
}

export async function requestReportEmail(token: string, retry = false) {
  const endpoint = emailEndpoint();
  const prior = matchingAttempt(token, endpoint);
  if (prior && !(retry && prior.status === "failed")) return;

  const attempt: Attempt = { token, endpoint, status: "sending" };
  publish(attempt);
  let status: Status = "unknown";
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token }),
      keepalive: true,
      signal: AbortSignal.timeout(45000),
    });
    const result = await response.json();
    if (response.ok && result.status === "accepted") status = "accepted";
    if (response.status === 503 && result.status === "failed") status = "failed";
  } catch {
    // A broken connection cannot tell us whether the provider accepted a send.
  }
  if (latest === attempt) publish({ ...attempt, status });
}
