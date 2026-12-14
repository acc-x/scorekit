import { NextRequest, NextResponse } from "next/server";
import { getReportStore } from "@/lib/report-store";
import { isLocalDemo } from "@/lib/local-demo";
import { demoLead } from "@/lib/report-store/demo";
import type { CreateReportInput } from "@/lib/report-store/types";

import { calculateScore, questions } from "@/lib/questions";
import { getActiveTemplateContent } from "@/lib/active-template";

export const runtime = "nodejs";

export async function POST(req: NextRequest): Promise<NextResponse> {
  let body: CreateReportInput;

  try {
    body = (await req.json()) as CreateReportInput;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (isLocalDemo() && body && typeof body === "object") {
    if (!body.submissionId) return NextResponse.json({ error: "Missing submission reference" }, { status: 400 });
    body.lead = demoLead;
  }

  if (!body?.templateId || !body?.result || !body?.lead) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  const { meta } = getActiveTemplateContent();
  if (body.templateId !== meta.templateId ||
      (body.templateVersion !== undefined && body.templateVersion !== meta.version)) {
    return NextResponse.json({ error: "Assessment changed. Please start again." }, { status: 409 });
  }
  if (!body.answers || typeof body.answers !== "object" ||
      (body.submissionId !== undefined && (typeof body.submissionId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.submissionId))) ||
      !["email", "name", "company", "role", "website"].every(key => typeof body.lead[key as keyof typeof body.lead] === "string" && body.lead[key as keyof typeof body.lead].trim())) {
    return NextResponse.json({ error: "Invalid submission" }, { status: 400 });
  }
  for (const question of questions) {
    if (question.category === "diagnostic" && !question.options?.some(option => "value" in option && option.value === body.answers[question.id])) {
      return NextResponse.json({ error: "Please complete all scored questions" }, { status: 400 });
    }
  }
  // Scores are derived from the submitted answers, never trusted from the browser.
  body.templateVersion = meta.version;
  body.result = calculateScore(body.answers as Record<string, number>);

  try {
    const store = getReportStore(req.headers);
    const { token } = await store.createReport(body);
    const report = await store.getReport(token);
    if (!report) throw new Error("Stored report could not be verified");
    return NextResponse.json({ token, report });
  } catch {
    console.error("[REPORT CREATE] Storage unavailable");
    return NextResponse.json({ error: "Report storage is temporarily unavailable. Your answers are saved in this tab; retrying will use the same submission reference." }, { status: 503 });
  }
}
