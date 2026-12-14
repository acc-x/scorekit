// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST as createReport } from "@/app/api/report/create/route";
import { POST as sendEmail } from "@/app/api/report/email/route";
import { buildTestAnswersForCurrentTemplate } from "@/lib/test-data/quizTestAnswers";
import { getActiveTemplateContent } from "@/lib/active-template";
import { getReportStore } from "./index";
import { demoLead } from "./demo";

const redis = vi.hoisted(() => ({ init: vi.fn(), get: vi.fn(), set: vi.fn() }));
vi.mock("@upstash/redis", () => ({
  Redis: class {
    constructor(config: unknown) {
      redis.init(config);
      return redis;
    }
  },
}));

const storageVars = [
  "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "KV_REST_API_URL", "KV_REST_API_TOKEN",
];
const host = "127.0.0.1:3000";
const headers = new Headers({ host, origin: `http://${host}` });
const templateId = getActiveTemplateContent().meta.templateId;
const answers = buildTestAnswersForCurrentTemplate();
const submit = (submissionId: string, extra = {}) => createReport(
  new NextRequest(`http://${host}/api/report/create`, {
    method: "POST", headers,
    body: JSON.stringify({ submissionId, templateId, answers, result: { percentage: -1 }, ...extra }),
  }),
);

beforeEach(() => {
  vi.clearAllMocks();
  for (const key of storageVars) vi.stubEnv(key, "");
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("SCOREKIT_DEMO", "1");
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Outbound request")));
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("isolated local demo", () => {
  it("shares an atomic retry across route instances and expires from original creation", async () => {
    const token = crypto.randomUUID();
    const response = await submit(token);
    expect(response.status).toBe(200);
    const { report } = await response.json();
    expect(report.lead).toEqual(demoLead);
    expect(report.result.percentage).toBeGreaterThan(0);
    expect(await getReportStore(headers).getReport(token)).toEqual(report);
    vi.advanceTimersByTime(14 * 60000);
    const retry = await submit(token, { lead: { email: "ignored@example.invalid" } });
    expect(await retry.json()).toEqual({ token, report });
    await expect(getReportStore(headers).createReport({
      ...report, submissionId: token, answers: {},
    })).rejects.toThrow("different submission");
    vi.advanceTimersByTime(60000);
    expect(await getReportStore(headers).getReport(token)).toBeNull();
    expect(redis.set).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("blocks even a direct email request", async () => {
    const token = crypto.randomUUID();
    await submit(token);
    const response = await sendEmail(new NextRequest(`http://${host}/api/report/email`, {
      method: "POST", headers, body: JSON.stringify({ token }),
    }));
    expect(response.status).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each<Record<string, string>>([
    { host: "preview.example.invalid" },
    { host, origin: "https://example.invalid" },
    { host, "x-forwarded-host": "example.invalid" },
    { host, "x-forwarded-for": "192.0.2.11" },
  ])("refuses non-local requests", (requestHeaders) => {
    expect(() => getReportStore(new Headers(requestHeaders))).toThrow("loopback");
  });

  it.each(storageVars)("refuses a demo with %s set", (key) => {
    vi.stubEnv(key, "synthetic");
    expect(() => getReportStore(headers)).toThrow("credentials");
  });

  it("requires explicit opt-in and never enables a production fallback", () => {
    vi.stubEnv("SCOREKIT_DEMO", "");
    expect(() => getReportStore(headers)).toThrow("Persistent report storage");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SCOREKIT_DEMO", "1");
    expect(() => getReportStore(headers)).toThrow("Persistent report storage");
  });

  it("surfaces a configured provider outage without using memory", async () => {
    vi.stubEnv("SCOREKIT_DEMO", "");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://example.invalid");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "synthetic");
    redis.set.mockRejectedValueOnce(new Error("unavailable"));
    const token = crypto.randomUUID();
    const response = await submit(token, { lead: demoLead });
    expect(response.status).toBe(503);
    expect(redis.set).toHaveBeenCalledTimes(1);
    vi.stubEnv("SCOREKIT_DEMO", "1");
    expect(() => getReportStore(headers)).toThrow("credentials");
    for (const key of storageVars) vi.stubEnv(key, "");
    expect(await getReportStore(headers).getReport(token)).toBeNull();
  });
});

describe("persistent storage credentials", () => {
  const manual = { url: "https://manual.invalid", token: "manual-test" };
  const managed = { url: "https://managed.invalid", token: "managed-test" };

  beforeEach(() => {
    vi.stubEnv("SCOREKIT_DEMO", "");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", undefined);
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", undefined);
    vi.stubEnv("KV_REST_API_URL", managed.url);
    vi.stubEnv("KV_REST_API_TOKEN", managed.token);
  });

  it.each([
    ["UPSTASH_REDIS_REST_URL", manual.url],
    ["UPSTASH_REDIS_REST_TOKEN", manual.token],
  ])("rejects %s alone even when managed credentials are complete", (key, value) => {
    vi.stubEnv(key, value);
    expect(() => getReportStore()).toThrow("Persistent report storage");
    expect(redis.init).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("uses the complete manual override as a pair", () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", manual.url);
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", manual.token);
    getReportStore();
    expect(redis.init).toHaveBeenCalledWith(expect.objectContaining(manual));
  });

  it("uses the managed pair only when there is no manual override", () => {
    getReportStore();
    expect(redis.init).toHaveBeenCalledWith(expect.objectContaining(managed));
  });
});
