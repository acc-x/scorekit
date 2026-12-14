export type ReportToken = string;

export interface ScoreResult {
  total: number;
  max: number;
  percentage: number;
  pillarScores: Record<string, number>;
  band: string;
}

export interface Lead {
  email: string;
  name: string;
  company: string;
  role: string;
  website: string;
}

export interface ReportRecord {
  token: ReportToken;
  createdAt: string;
  templateId: string;
  /** Absent on records stored before version stamping. */
  templateVersion?: string;
  answers: Record<string, unknown>;
  result: ScoreResult;
  lead: Lead;
}

export interface CreateReportInput {
  submissionId?: string;
  templateId: string;
  templateVersion?: string;
  answers: Record<string, unknown>;
  result: ScoreResult;
  lead: Lead;
}

export interface EmailDelivery {
  status: "sending" | "accepted" | "failed" | "unknown";
  updatedAt: string;
}

export interface ReportStore {
  getEmailDelivery(token: ReportToken): Promise<EmailDelivery | null>;
  claimEmailDelivery(token: ReportToken): Promise<boolean>;
  setEmailDelivery(token: ReportToken, delivery: EmailDelivery): Promise<void>;
  createReport(input: CreateReportInput): Promise<{ token: ReportToken }>;
  getReport(token: ReportToken): Promise<ReportRecord | null>;
}
