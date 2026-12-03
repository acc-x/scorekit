import type { ReportStore } from "./types";
import { createLocalReportStore } from "./local";

export function getReportStore(): ReportStore {
  // Support both manually-set var names and the names Vercel's KV integration auto-creates
  const url =
    process.env.UPSTASH_REDIS_REST_URL ??
    process.env.KV_REST_API_URL;
  if (url) {
    const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
    if (!token) throw new Error("Report storage credentials are incomplete");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createUpstashReportStore } = require("./upstash") as typeof import("./upstash");
    return createUpstashReportStore();
  }
  if (typeof window === "undefined" && process.env.NODE_ENV === "production") {
    throw new Error("Persistent report storage is not configured");
  }
  return createLocalReportStore();
}
