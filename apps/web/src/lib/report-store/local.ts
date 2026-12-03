import type { CreateReportInput, ReportRecord, ReportStore, ReportToken } from "./types";

const STORAGE_KEY_PREFIX = "scorekit_report_";

function getStorageKey(token: ReportToken): string {
  return `${STORAGE_KEY_PREFIX}${token}`;
}

function generateToken(): ReportToken {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && "randomUUID" in cryptoObj) {
    return (cryptoObj as Crypto).randomUUID();
  }
  return `rpt_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;
}

export function createLocalReportStore(): ReportStore {
  return {
    async getEmailDelivery() { return null; },
    async claimEmailDelivery() { throw new Error("Email requires persistent server storage"); },
    async setEmailDelivery() { throw new Error("Email requires persistent server storage"); },
    async createReport(input: CreateReportInput) {
      if (typeof localStorage === "undefined") {
        throw new Error(
          "localStorage is not available (running server-side). " +
            "Set UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN for server-side report storage."
        );
      }
      const token = generateToken();
      const record: ReportRecord = {
        token,
        createdAt: new Date().toISOString(),
        templateId: input.templateId,
        answers: input.answers,
        result: input.result,
        lead: input.lead,
      };

      localStorage.setItem(getStorageKey(token), JSON.stringify(record));
      return { token };
    },
    async getReport(token: ReportToken): Promise<ReportRecord | null> {
      // localStorage is browser-only; return null when called server-side
      if (typeof localStorage === "undefined") return null;

      const raw = localStorage.getItem(getStorageKey(token));
      if (!raw) return null;

      try {
        return JSON.parse(raw) as ReportRecord;
      } catch {
        return null;
      }
    },
  };
}
