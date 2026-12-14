import { Redis } from "@upstash/redis";
import { reportVersion } from "../report-version";
import type { CreateReportInput, EmailDelivery, ReportRecord, ReportStore, ReportToken } from "./types";

const KEY_PREFIX = "scorekit:report:";
const TTL_SECONDS = 60 * 60 * 24 * 365; // 1 year

function generateToken(): ReportToken {
  return crypto.randomUUID();
}

export function createUpstashReportStore(): ReportStore {
  // Any explicit manual override owns the entire pair. Never send a managed
  // token to a manual endpoint, or a manual token to the managed endpoint.
  let url = process.env.UPSTASH_REDIS_REST_URL;
  let token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url === undefined && token === undefined) {
    url = process.env.KV_REST_API_URL;
    token = process.env.KV_REST_API_TOKEN;
  }
  if (!url?.trim() || !token?.trim()) throw new Error("Persistent report storage is not configured");

  const redis = new Redis({
    url,
    token,
    retry: false,
    signal: () => AbortSignal.timeout(10000),
  });

  return {
    async getEmailDelivery(token) {
      return await redis.get<EmailDelivery>(`scorekit:email:${token}`);
    },
    async claimEmailDelivery(token) {
      // No lease expiry: an interrupted provider request may have been accepted.
      // Only a definite failure permits another send.
      const claimed = await redis.eval(`
        local current = redis.call("GET", KEYS[1])
        if current and cjson.decode(current).status ~= "failed" then return 0 end
        redis.call("SET", KEYS[1], ARGV[1], "EX", ARGV[2])
        return 1
      `, [`scorekit:email:${token}`], [JSON.stringify({status: "sending", updatedAt: new Date().toISOString()}), TTL_SECONDS]);
      return claimed === 1;
    },
    async setEmailDelivery(token, delivery) {
      await redis.set(`scorekit:email:${token}`, JSON.stringify(delivery), {ex: TTL_SECONDS});
    },
    async createReport(input: CreateReportInput) {
      const token = input.submissionId ?? generateToken();
      const record: ReportRecord = {
        token,
        createdAt: new Date().toISOString(),
        templateId: input.templateId,
        templateVersion: input.templateVersion,
        answers: input.answers,
        result: input.result,
        lead: input.lead,
      };
      const created = await redis.set(`${KEY_PREFIX}${token}`, JSON.stringify(record), {
        ex: TTL_SECONDS,
        nx: true,
      });
      if (!created) {
        const existing = await this.getReport(token);
        if (!existing || reportVersion(existing) !== reportVersion(record) ||
            JSON.stringify([existing.templateId, existing.answers, existing.result, existing.lead]) !==
            JSON.stringify([record.templateId, record.answers, record.result, record.lead])) {
          throw new Error("Report token belongs to a different submission");
        }
      }
      return { token };
    },

    async getReport(token: ReportToken): Promise<ReportRecord | null> {
      const raw = await redis.get<string>(`${KEY_PREFIX}${token}`);
      if (!raw) return null;
      try {
        return typeof raw === "string" ? JSON.parse(raw) : (raw as ReportRecord);
      } catch {
        return null;
      }
    },
  };
}
