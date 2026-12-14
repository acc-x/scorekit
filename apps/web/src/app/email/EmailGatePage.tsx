"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import type { ScoreResult } from "@/lib/report-store/types";
import { requestReportEmail } from "@/lib/report-email";
import { useLocalDemo } from "@/components/LocalDemo";
import { captureQuizCompleted } from "@/lib/analytics";
import { publicReportUrl, reportApiPath, reportPath } from "@/lib/urls";

interface EmailGatePageProps {
  heading: string;
  subheading: string;
  ctaText: string;
  templateId: string;
  templateVersion: string;
  privacyPolicyUrl: string;
  consentText?: string;
}

const normalizeWebsite = (value: string): string => {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
};

export function EmailGatePage({ heading, subheading, ctaText, templateId, templateVersion, privacyPolicyUrl, consentText }: EmailGatePageProps) {
  const router = useRouter();
  const demo = useLocalDemo();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("");
  const [website, setWebsite] = useState("");
  const [consented, setConsented] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [needsRestart, setNeedsRestart] = useState(false);
  const [hasResult, setHasResult] = useState<boolean | null>(null); // null = not yet checked

  useEffect(() => {
    const stored = sessionStorage.getItem("scorekit_result");
    if (!stored) {
      router.push("/quiz");
    } else {
      try {
        const completed = JSON.parse(stored);
        // A server rejection must survive a later navigation-context render.
        if (completed?.templateId !== templateId || completed?.templateVersion !== templateVersion || !completed.result) {
          setNeedsRestart(true);
          return;
        }
        setHasResult(true);
      } catch {
        setNeedsRestart(true);
      }
    }
  }, [router, templateId, templateVersion]);

  const sendWebhook = (payload: Record<string, unknown> & { token: string }) => {
    const webhookUrl = process.env.NEXT_PUBLIC_WEBHOOK_URL;
    if (!webhookUrl) return;
    let reportUrl: string;
    // Retired AX receiver: do not send respondent data to an unmaintained host.
    try {
      if (new URL(webhookUrl).hostname === "n8n.heyandycarroll.com") return;
      reportUrl = publicReportUrl(payload.token, window.location.origin);
    } catch { return; }
    fetch(webhookUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...payload, report_url: reportUrl }),
    }).catch((error) => {
      console.error("Webhook submission failed:", error);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const storedAnswers = sessionStorage.getItem("scorekit_answers");
      const storedResult = sessionStorage.getItem("scorekit_result");

      if (!storedResult) {
        setIsSubmitting(false);
        router.push("/quiz");
        return;
      }

      const answers = storedAnswers ? (JSON.parse(storedAnswers) as Record<string, unknown>) : {};
      const completed = JSON.parse(storedResult);
      if (completed?.templateId !== templateId || completed?.templateVersion !== templateVersion || !completed.result) {
        setNeedsRestart(true);
        return;
      }
      const result = completed.result as ScoreResult;
      const normalizedWebsite = normalizeWebsite(website);

      const lead = demo ? undefined : { email, name, company, role, website: normalizedWebsite };
      const payload = { templateId, templateVersion, answers, result, lead };
      // Quiz completion resets this reference. Demo retries need no second copy of the answers.
      const payloadJson = demo ? "local-demo" : JSON.stringify(payload);
      const previous = JSON.parse(sessionStorage.getItem("scorekit_submission") ?? "null") as { payload: string; id: string } | null;
      const submissionId = previous?.payload === payloadJson ? previous.id : crypto.randomUUID();
      // Persist before the request, including when its response is lost.
      sessionStorage.setItem("scorekit_submission", JSON.stringify({ payload: payloadJson, id: submissionId }));
      const createRes = await fetch(reportApiPath("create"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...payload, submissionId }),
      });

      if (!createRes.ok) {
        if (createRes.status === 409) {
          setNeedsRestart(true);
          return;
        }
        if (createRes.status === 404) {
          console.error(`[REPORT] POST ${reportApiPath("create")} returned 404. Check NEXT_PUBLIC_BASE_PATH and the deployment route.`);
          setSubmitError("We could not find the report service. Your answers are saved in this tab. Please contact the assessment organiser.");
          setIsSubmitting(false);
          return;
        }
        console.error("[REPORT] Report creation failed with status", createRes.status);
        setSubmitError(createRes.status === 400
          ? "We could not validate your assessment. Check your details and complete all scored questions before submitting again."
          : "Report storage is temporarily unavailable. Your answers are saved in this tab. Please retry here; we will use the same submission reference.");
        setIsSubmitting(false);
        return;
      }

      const { token, report: reportRecord } = await createRes.json() as { token: string; report: import("@/lib/report-store/types").ReportRecord };
      if (!token || !reportRecord) throw new Error("Report creation was not confirmed");

      if (demo) {
        router.push(reportPath(token));
        return;
      }
      captureQuizCompleted(templateId);

      // Fire-and-forget webhook for Airtable/n8n ingestion
      if (typeof window !== "undefined") {
        sendWebhook({
          source: "scorekit",
          template_id: templateId,
          token,
          email,
          name,
          company,
          role,
          website: normalizedWebsite,
          overall_score: reportRecord.result.percentage,
          overall_band: reportRecord.result.band,
          primary_constraint: undefined,
          pillar_scores: reportRecord.result.pillarScores,
          answers: reportRecord.answers,
          consent_given: true,
          consent_timestamp: new Date().toISOString(),
          privacy_policy_url: privacyPolicyUrl,
        });
      }

      // A slow provider must not delay a stored report. The report screen
      // observes this attempt without starting a second send.
      void requestReportEmail(token);
      router.push(reportPath(token));
    } catch {
      setSubmitError("Something went wrong. Please try again.");
      setIsSubmitting(false);
    }
  };

  if (needsRestart) {
    return (
      <main className="page-bg min-h-screen flex items-center justify-center px-4">
        <div className="card max-w-md space-y-4">
          <p role="alert">This assessment has changed. Please start again so your answers match the current questions.</p>
          <button type="button" className="btn-primary" onClick={() => router.push("/quiz")}>Start again</button>
        </div>
      </main>
    );
  }

  if (!hasResult) {
    return (
      <main className="page-bg min-h-screen flex items-center justify-center">
        <div className="animate-pulse muted-text">Loading...</div>
      </main>
    );
  }

  if (demo) {
    return (
      <main className="page-bg flow-shell">
        <form onSubmit={handleSubmit} className="card max-w-md text-center space-y-4">
          <h1 className="section-heading text-2xl">Preview your local demo report</h1>
          <p className="body-text">We use a sample name and company. Email, lead capture and analytics are off.</p>
          <p className="body-text">Download the PDF before your report expires in 15 minutes or when the server restarts.</p>
          {submitError && <p role="alert" className="text-error">{submitError}</p>}
          <button type="submit" disabled={isSubmitting} className="btn-primary">
            {isSubmitting ? "Generating report..." : "View demo report"}
          </button>
        </form>
      </main>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="page-bg flow-shell">
      <div className="flow-panel flow-panel-sm">
        <div className="flow-panel-header">
          <div className="text-center">
            <div className="icon-badge mb-3">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <h1 className="section-heading text-2xl mb-1">{heading}</h1>
            <p className="body-text">{subheading}</p>
          </div>
        </div>

        <div className="flow-panel-body">
          <div className="space-y-4">
            <div>
              <label htmlFor="name" className="form-label">
                Your name <span className="text-error">*</span>
              </label>
              <input
                type="text" id="name" required value={name}
                onChange={(e) => setName(e.target.value)}
                className="form-input" placeholder="Jane Smith"
              />
            </div>

            <div>
              <label htmlFor="email" className="form-label">
                Work email <span className="text-error">*</span>
              </label>
              <input
                type="email" id="email" required value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="form-input" placeholder="jane@company.com"
              />
            </div>

            <div>
              <label htmlFor="company" className="form-label">
                Company <span className="text-error">*</span>
              </label>
              <input
                type="text" id="company" required value={company}
                onChange={(e) => setCompany(e.target.value)}
                className="form-input" placeholder="Acme Inc"
              />
            </div>

            <div>
              <label htmlFor="role" className="form-label">
                Role / title <span className="text-error">*</span>
              </label>
              <input
                type="text" id="role" required value={role}
                onChange={(e) => setRole(e.target.value)}
                className="form-input" placeholder="Founder / COO / VP Ops"
              />
            </div>

            <div>
              <label htmlFor="website" className="form-label">
                Company website <span className="text-error">*</span>
              </label>
              <input
                type="text" id="website" required value={website}
                onChange={(e) => setWebsite(e.target.value)}
                className="form-input" placeholder="e.g. acme.com"
                inputMode="url" autoCapitalize="none" autoCorrect="off" autoComplete="url"
              />
            </div>

            <label className="flex items-start gap-3 cursor-pointer mt-4">
              <input
                type="checkbox"
                required
                checked={consented}
                onChange={(e) => setConsented(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 accent-[var(--color-primary)]"
              />
              <span className="text-sm text-gray-600 leading-snug">
                {consentText ?? (
                  <>
                    I agree to the{" "}
                    <a
                      href={privacyPolicyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline hover:text-gray-900"
                    >
                      Privacy Policy
                    </a>{" "}
                    and consent to receiving my report and occasional relevant updates by email.
                  </>
                )}
              </span>
            </label>

            <p className="muted-text text-center mt-2">
              We&apos;ll send a PDF copy to your inbox. No spam, ever.
            </p>

            {submitError && (
              <p role="alert" className="text-sm text-red-600 text-center mt-2">{submitError}</p>
            )}
          </div>
        </div>

        <div className="flow-panel-footer">
          <div className="flow-panel-footer-inner">
            <div className="flow-actions" />
            <div className="flow-actions">
              <button type="submit" disabled={isSubmitting} className="btn-primary">
                {isSubmitting ? "Generating report..." : ctaText}
              </button>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
