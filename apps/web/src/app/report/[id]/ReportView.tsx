"use client";

import { requestReportEmail, useReportEmailStatus } from "@/lib/report-email";
import { useRouter } from "next/navigation";
import { scoreLevelForPillar } from "@scorekit/core";
import { questions, sections } from "@/lib/questions";
import { projectReport } from "@/lib/report-model";
import { REPORT_UNAVAILABLE } from "@/lib/report-version";
import type { EmailDelivery, ReportRecord } from "@/lib/report-store/types";
import type { TemplateContent } from "@/lib/active-template";
import { SiteHeader } from "@/components/SiteHeader";
import { DownloadPdfButton } from "@/components/DownloadPdfButton";

interface ReportViewProps {
  token: string;
  delivery?: EmailDelivery | null;
  loadFailed?: boolean;
  demo?: boolean;
  initialReport: ReportRecord | null;
  content: TemplateContent;
}

export function ReportUnavailable() {
  return (
    <main className="page-bg min-h-screen flex items-center justify-center px-4">
      <div role="alert" className="card max-w-md text-center">
        <h1 className="section-heading mb-2">{REPORT_UNAVAILABLE}</h1>
        <p>This site cannot show the assessment as you took it. Check your original email for an attached PDF.</p>
      </div>
    </main>
  );
}

export function ReportView({ token, initialReport, content, delivery, loadFailed, demo }: ReportViewProps) {
  const router = useRouter();
  const emailStatus = useReportEmailStatus(token, delivery?.status);
  const report = initialReport;

  if (loadFailed) {
    return <main className="page-bg min-h-screen flex items-center justify-center px-4"><div role="alert" className="card max-w-md text-center"><h1 className="section-heading mb-2">Report temporarily unavailable</h1><p>We could not reach report storage. Keep this link and refresh later; you do not need to repeat the assessment.</p></div></main>;
  }

  if (!report) {
    return (
      <main className="page-bg min-h-screen flex items-center justify-center px-4">
        <div className="card max-w-md w-full text-center">
          <h1 className="section-heading mb-2">{demo ? "This local demo report has expired" : "This report link isn’t valid"}</h1>
          <p className="body-text mb-6">
            {demo ? "Demo reports last 15 minutes and disappear when the server restarts." : "It may have expired or the address may be incorrect."}
          </p>
          <button onClick={() => router.push("/quiz")} className="btn-primary">
            Start the assessment again
          </button>
        </div>
      </main>
    );
  }

  const model = projectReport(report, content, { questions, sections });
  if (!model) return <ReportUnavailable />;
  const {
    result, lead, reportTitle, band, sectionHeadings, nextSteps, cta,
    scores, focus, strength: strongest, priority, scoredPillars, contextPillars,
  } = model;

  const logoPath = content.brand?.logoPath ?? content.brand?.logo?.light ?? "/logos/accelerator.svg";
  const brandName = content.brand?.name ?? "ScoreKit";

  return (
    <div className="min-h-screen" style={{ backgroundColor: "var(--color-bg-light)" }}>
      <SiteHeader
        logoPath={logoPath}
        brandName={brandName}
        action={<DownloadPdfButton token={token} report={report} />}
      />

      <main>
      {demo && <p className="text-center p-3">Local demo · Download your PDF before the report expires in 15 minutes or at server restart.</p>}
      {/* Hero Section */}
      <div className="hero-dark">
        <div className="max-w-4xl mx-auto px-6 py-16">
          <div className="text-sm font-medium uppercase tracking-wide mb-2"
            style={{ color: "var(--color-text-on-dark-muted)" }}>
            {reportTitle}
          </div>
          <h1 className="text-display text-3xl md:text-4xl mb-4 leading-tight">
            {band.headline}
          </h1>
          <p className="text-lg mb-8 leading-relaxed" style={{ color: "var(--color-text-on-dark-muted)" }}>
            {band.intro}
          </p>
          <div className="inline-flex items-center gap-4 bg-white/10 backdrop-blur rounded-sm px-6 py-4">
            <div>
              <div className="text-sm" style={{ color: "var(--color-text-on-dark-muted)" }}>Your Score</div>
              <div className="text-4xl font-bold">{result.percentage}%</div>
            </div>
            <div className="w-px h-12 bg-white/20" />
            <div>
              <div className="text-sm" style={{ color: "var(--color-text-on-dark-muted)" }}>Maturity Band</div>
              <div className="text-2xl font-semibold" style={{ color: "var(--color-primary)" }}>
                {result.band}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 py-10">
        {/* Pillar Overview */}
        <section className="mb-10">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            {sectionHeadings.pillarScores ?? "Your scores by area"}
          </h2>
          <div className="grid gap-2">
            {scores.map(({ id, label, score, level }) => {
              const percentage = (score / 5) * 100;
              // low/high use semantic colours; medium uses the brand primary so it
              // inherits correctly from any template rather than hardcoding amber.
              const barColor = level === "low"
                ? "bg-red-500"
                : level === "high"
                ? "bg-emerald-500"
                : undefined;
              return (
                <div key={id} className="bg-white rounded-lg border border-gray-200 px-4 py-3">
                  <div className="flex justify-between items-center mb-1.5">
                    <span className="text-sm font-medium text-gray-900">{label}</span>
                    <span className="text-xs font-medium text-gray-500">{score.toFixed(1)} / 5</span>
                  </div>
                  <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500${barColor ? ` ${barColor}` : ""}`}
                      style={{
                        width: `${percentage}%`,
                        ...(barColor ? {} : { backgroundColor: "var(--color-primary)" }),
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Key Insights */}
        <section className="mb-10">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            {sectionHeadings.keyInsights ?? "Key Insights"}
          </h2>
          <div className="space-y-3">
            {focus.map(({ id, label, level, insight }) => {
              const borderColors = { low: "border-l-red-500", medium: "border-l-amber-500", high: "border-l-emerald-500" };
              return (
                <div key={id}
                  className={`bg-white rounded-lg border border-gray-200 border-l-4 ${borderColors[level]} px-5 py-4`}>
                  <div className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-1">
                    {label}
                  </div>
                  <h3 className="text-base font-semibold text-gray-900 mb-1">{insight.title}</h3>
                  <p className="text-sm text-gray-600 leading-relaxed">{insight.insight}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Strength Callout */}
        {strongest && strongest.level !== "low" && (
          <section className="mb-10">
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5">
              <div className="flex items-start gap-4">
                <div className="shrink-0 w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center">
                  <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <div>
                  <h3 className="font-semibold text-emerald-900 mb-1">
                    Your Strongest Area: {strongest.label}
                  </h3>
                  <p className="text-emerald-700">
                    {strongest.insight.insight}
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* How we calculated your scores */}
        {scoredPillars.length > 0 && (
          <section className="mb-10">
            <h2 className="text-2xl font-bold text-gray-900 mb-1">
              {sectionHeadings.howWeScore ?? "How we calculated your scores"}
            </h2>
            <p className="text-sm text-gray-500 mb-4">
              Your answers, grouped by pillar.
            </p>
            <div className="space-y-3">
              {scoredPillars.map((pillar) => {
                  const pillarScore = result.pillarScores[pillar.pillarId];
                  const pillarLevel = scoreLevelForPillar(pillarScore);
                  const borderClass = pillarLevel === "low" ? "border-l-red-500" : pillarLevel === "high" ? "border-l-emerald-500" : "border-l-amber-500";
                  return (
                <div key={pillar.pillarId} className={`bg-white rounded-lg border border-gray-200 border-l-4 ${borderClass} overflow-hidden`}>
                  {/* Pillar label row */}
                  <div className="px-4 py-2.5 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-gray-600">
                      {pillar.pillarName}
                    </span>
                    <span className="text-xs font-medium text-gray-500">{pillarScore.toFixed(1)} / 5</span>
                  </div>
                  {/* Q&A rows */}
                  <dl>
                    {pillar.answers.map((answer) => (
                      <div
                        key={answer.questionId}
                        className="flex flex-col gap-0.5 sm:grid sm:grid-cols-2 sm:items-baseline sm:gap-x-6 px-4 py-2.5 border-b border-gray-50 last:border-b-0"
                      >
                        <dt className="text-xs text-gray-400 leading-snug">{answer.questionText}</dt>
                        <dd className="text-sm font-semibold text-gray-800 wrap-break-word sm:text-right">{answer.displayAnswer}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
                  );
                })}
            </div>
          </section>
        )}

        {/* Your Profile — non-scored (context) sections */}
        {contextPillars.length > 0 && (
          <section className="mb-10">
            <h2 className="text-2xl font-bold text-gray-900 mb-1">
              {sectionHeadings.profile ?? "Your Profile"}
            </h2>
            <p className="text-sm text-gray-500 mb-4">
              The context you provided at the start of the assessment.
            </p>
            <div className="space-y-3">
              {contextPillars.map((pillar) => (
                  <div key={pillar.pillarId} className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                    <div className="px-4 py-2.5 border-b border-gray-100 bg-gray-50">
                      <span className="text-xs font-semibold uppercase tracking-wider text-gray-600">
                        {pillar.pillarName}
                      </span>
                    </div>
                    <dl>
                      {pillar.answers.map((answer) => (
                        <div
                          key={answer.questionId}
                          className="flex flex-col gap-0.5 sm:grid sm:grid-cols-2 sm:items-baseline sm:gap-x-6 px-4 py-2.5 border-b border-gray-50 last:border-b-0"
                        >
                          <dt className="text-xs text-gray-400 leading-snug">{answer.questionText}</dt>
                          <dd className="text-sm font-semibold text-gray-800 wrap-break-word sm:text-right">{answer.displayAnswer}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ))}
            </div>
          </section>
        )}

        {/* Next Steps */}
        <section className="mb-10">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            {sectionHeadings.nextSteps ?? "Your Next Steps"}
          </h2>
          <div className="bg-white rounded-xl border border-gray-200 px-5 py-4">
            <ol className="space-y-3">
              {nextSteps.map((step, i) => (
                <li key={step.title} className="flex gap-3">
                  <span
                    className="shrink-0 w-7 h-7 rounded-full font-semibold text-sm flex items-center justify-center text-white"
                    style={{ backgroundColor: "var(--color-primary)" }}
                  >
                    {i + 1}
                  </span>
                  <div>
                    <div className="text-sm font-semibold text-gray-900">{step.title}</div>
                    <div className="text-sm text-gray-500 leading-snug mt-0.5">
                      {i === 1 && priority ? (
                        <>
                          For you, that&apos;s{" "}
                          <strong>{priority.label}</strong>.{" "}
                          {step.description}
                        </>
                      ) : (
                        step.description
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* CTA */}
        <section className="mb-12">
          <div className="hero-dark rounded-sm p-8 text-center">
            <h2 className="text-display text-2xl mb-3">{cta.headline}</h2>
            <p className="mb-6 max-w-xl mx-auto" style={{ color: "var(--color-text-on-dark-muted)" }}>
              {cta.body}
            </p>
            {cta.url ? (
              <a href={cta.url} target="_blank" rel="noopener noreferrer" className="btn-primary">{cta.buttonText}</a>
            ) : (
              <button className="btn-primary">{cta.buttonText}</button>
            )}
          </div>
        </section>

        {/* Footer */}
        <footer className="text-center text-sm text-gray-500 border-t border-gray-200 pt-8">
          <p className="mb-2">
            Prepared for <strong>{lead.name}</strong> at <strong>{lead.company}</strong>
          </p>
          <p className="mb-4">
            Your PDF report is available via the Download button above.
          </p>
          <p role="status" className="mb-4">
            {demo ? "Local demo. No email will be sent." :
             emailStatus === "accepted" ? "Our email provider has accepted the report email. Check your inbox and spam folder. Inbox delivery is not yet confirmed." :
             emailStatus === "failed" ? "We could not submit your report email. You can download the PDF now or retry email below." :
             emailStatus === "sending" || emailStatus === "unknown" ? "Email submission is unconfirmed. Check your inbox before requesting help. We will not automatically send a duplicate. Your PDF is available above." :
             "Email delivery has not been confirmed for this report. Your PDF is available above."}
          </p>
          {!demo && emailStatus === "failed" && <button className="btn-primary mb-4" onClick={() => void requestReportEmail(token, true)}>Retry report email</button>}
          <p className="text-xs text-gray-400">Report ID: {report.token}</p>
        </footer>
      </div>
      </main>
    </div>
  );
}
