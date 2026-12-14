import { NextRequest, NextResponse } from "next/server";
import { publicReportUrl } from "@/lib/urls";
import { renderPdf } from "../pdf/route";
import { getEmailProvider } from "@/lib/email-provider";
import { getActiveTemplateContent } from "@/lib/active-template";
import { REPORT_UNAVAILABLE, supportsReport } from "@/lib/report-version";
import { isLocalDemo } from "@/lib/local-demo";
import { getReportStore } from "@/lib/report-store";
import { EmailRejectedError } from "@/lib/email-provider/brevo";
import type { ReportRecord } from "@/lib/report-store/types";

export const runtime = "nodejs";

export async function POST(req: NextRequest): Promise<NextResponse> {
  if (isLocalDemo()) {
    return NextResponse.json({ error: "Local demo email is disabled" }, { status: 403 });
  }
  let token: string;
  try {
    const body = await req.json();
    token = body.token;
    if (typeof token !== "string" || !/^[0-9a-f-]{36}$/i.test(token)) throw new Error();
  } catch {
    return NextResponse.json({ error: "Invalid report token" }, { status: 400 });
  }

  let store: ReturnType<typeof getReportStore> | undefined;
  let claimed = false;
  let providerStarted = false;
  try {
    store = getReportStore();
    // The recipient and scores come only from the stored report, not request data.
    const report = await store.getReport(token);
    if (!report) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 });
    }
    const template = getActiveTemplateContent();
    if (!supportsReport(report, template)) {
      return NextResponse.json({ error: REPORT_UNAVAILABLE }, { status: 409 });
    }
    claimed = await store.claimEmailDelivery(token);
    if (!claimed) {
      const delivery = await store.getEmailDelivery(token);
      return NextResponse.json({ status: delivery?.status ?? "unknown" }, { status: delivery?.status === "accepted" ? 200 : 202 });
    }
    const pdfBuffer = await renderPdf(report);
    const reportUrl = publicReportUrl(token);
    providerStarted = true;
    await getEmailProvider().sendEmail({
      to: { email: report.lead.email, name: report.lead.name },
      subject: `Your ${template.meta.templateName} is ready`,
      htmlBody: buildEmailHtml(report, reportUrl, template),
      attachments: [{ name: `${template.meta.templateId}-report-${token.slice(0, 8)}.pdf`, content: pdfBuffer.toString("base64"), contentType: "application/pdf" }],
    });
    await store.setEmailDelivery(token, { status: "accepted", updatedAt: new Date().toISOString() });
    // Provider acceptance is not evidence of inbox receipt.
    return NextResponse.json({ status: "accepted" });
  } catch (err) {
    let status = "unknown";
    if (claimed && store) {
      const outcome = !providerStarted || err instanceof EmailRejectedError ? "failed" : "unknown";
      // Only a durable, definite failure permits a retry. A failed claim or
      // an interrupted acceptance write must not present a resend button.
      try {
        await store.setEmailDelivery(token, { status: outcome, updatedAt: new Date().toISOString() });
        status = outcome;
      } catch { /* The existing claim remains authoritative. */ }
    }
    console.error("[EMAIL] Submission could not be confirmed");
    return NextResponse.json({ status, error: "Email submission could not be confirmed. Your report and PDF remain available." }, { status: 503 });
  }
}

function buildEmailHtml(report: ReportRecord, reportUrl: string, template: import("@scorekit/core").TemplateContent): string {
  const primaryColor = template.brand?.colors?.primary ?? "#0aadce";
  const quizName = template.meta.templateName;

  const pillarRows = Object.entries(report.result.pillarScores ?? {})
    .map(([pillarId, score]) => {
      const label = template.pillarLabels[pillarId] ?? pillarId;
      const pct = Math.round((score / 5) * 100);
      return `
        <tr>
          <td style="padding: 6px 0; color: #374151;">${escapeHtml(label)}</td>
          <td style="padding: 6px 0; text-align: right; font-weight: 600; color: ${primaryColor};">${pct}%</td>
        </tr>`;
    })
    .join("");

  return `
<!DOCTYPE html>
<html>
<body style="font-family: Inter, Arial, sans-serif; color: #111827; max-width: 600px; margin: 0 auto; padding: 0;">

  <div style="background: ${primaryColor}; padding: 24px 32px;">
    <p style="margin: 0; color: #fff; font-size: 18px; font-weight: 700;">${escapeHtml(quizName)}</p>
  </div>

  <div style="padding: 32px;">
    <h2 style="color: #111827; margin-top: 0;">Hi ${escapeHtml(report.lead.name)},</h2>
    <p style="color: #374151;">Your report is ready. Here's a summary of your results:</p>

    <div style="background: #f9fafb; border-radius: 8px; padding: 20px; margin: 20px 0; border-left: 4px solid ${primaryColor};">
      <p style="margin: 0 0 4px; font-size: 13px; color: #6b7280; text-transform: uppercase; letter-spacing: 0.05em;">Overall Score</p>
      <p style="margin: 0; font-size: 32px; font-weight: 700; color: ${primaryColor};">${report.result.percentage}%</p>
      <p style="margin: 8px 0 0; font-size: 15px; color: #374151;"><strong>Maturity Band:</strong> ${escapeHtml(report.result.band)}</p>
    </div>

    ${pillarRows ? `
    <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
      <thead>
        <tr><th colspan="2" style="text-align: left; padding-bottom: 8px; font-size: 13px; color: #6b7280; text-transform: uppercase; letter-spacing: 0.05em; border-bottom: 1px solid #e5e7eb;">Your scores by area</th></tr>
      </thead>
      <tbody>${pillarRows}</tbody>
    </table>` : ""}

    <p style="margin: 28px 0 16px;">
      <a href="${reportUrl}" style="display: inline-block; background: ${primaryColor}; color: #fff; padding: 14px 28px; border-radius: 6px; text-decoration: none; font-weight: 600; font-size: 15px;">
        View Your Full Report
      </a>
    </p>
    <p style="color: #374151; font-size: 14px;">Your PDF report is also attached to this email for future reference.</p>

    <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 28px 0;" />
    <p style="font-size: 12px; color: #9ca3af; margin: 0;">
      Prepared for ${escapeHtml(report.lead.name)} at ${escapeHtml(report.lead.company)}
    </p>
  </div>

</body>
</html>
  `.trim();
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
