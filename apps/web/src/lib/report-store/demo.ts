import { isDeepStrictEqual } from "node:util";
import type { Lead, ReportRecord, ReportStore } from "./types";

export const demoLead: Lead = {
  name: "Demo Participant",
  email: "demo@example.invalid",
  company: "Example Company",
  role: "Demo",
  website: "https://example.invalid",
};

const lifetimeMs = 15 * 60 * 1000;
const maxReports = 100;
type Entry = { report: ReportRecord; expiresAt: number };

// Next dev bundles the create route and the server component independently.
// Share only in this process. No browser, filesystem or network persistence.
const shared = globalThis as typeof globalThis & { scorekitDemoReports?: Map<string, Entry> };

export function createDemoReportStore(): ReportStore {
  const reports = shared.scorekitDemoReports ??= new Map<string, Entry>();
  function lookup(token: string) {
    const entry = reports.get(token);
    if (!entry) return null;
    if (entry.expiresAt > Date.now()) return entry.report;
    reports.delete(token);
    return null;
  }

  return {
    async createReport({ submissionId: token, ...input }) {
      if (!token) throw new Error("A demo submission reference is required");
      const existing = lookup(token);
      const data = { ...input, lead: demoLead };
      if (existing) {
        if (!isDeepStrictEqual(existing, { ...data, token, createdAt: existing.createdAt })) {
          throw new Error("Report token belongs to a different submission");
        }
        return { token: existing.token };
      }
      if (reports.size >= maxReports) throw new Error("Demo storage is full");
      const report = { ...data, token, createdAt: new Date().toISOString() };
      const entry = { report, expiresAt: Date.now() + lifetimeMs };
      reports.set(token, entry);
      // Remove even when the process is idle. A retry cannot extend the TTL.
      setTimeout(() => {
        if (reports.get(token) === entry) reports.delete(token);
      }, lifetimeMs).unref();
      return { token };
    },
    async getReport(token) { return lookup(token); },
    async getEmailDelivery() { return null; },
    async claimEmailDelivery() { return false; },
    async setEmailDelivery() { throw new Error("Demo email is disabled"); },
  };
}
