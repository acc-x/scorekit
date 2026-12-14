import type { ReportStore } from "./types";
import { createUpstashReportStore } from "./upstash";
import { createDemoReportStore } from "./demo";
import { hasStorageCredentials, isLocalDemo, isLoopbackRequest } from "@/lib/local-demo";

export function getReportStore(headers?: Pick<Headers, "get">): ReportStore {
  if (isLocalDemo()) {
    if (hasStorageCredentials()) throw new Error("Remove report storage credentials to use local demo mode");
    if (!headers || !isLoopbackRequest(headers)) throw new Error("Demo requires a loopback request");
    return createDemoReportStore();
  }

  return createUpstashReportStore();
}
