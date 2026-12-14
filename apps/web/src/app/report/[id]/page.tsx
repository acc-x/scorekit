import { headers } from "next/headers";
import { isLocalDemo } from "@/lib/local-demo";
import { getReportStore } from "@/lib/report-store";
import { getActiveTemplateContent } from "@/lib/active-template";
import { historicalReadinessScores, supportsReport } from "@/lib/report-version";
import { ReportView, ReportUnavailable } from "./ReportView";

export default async function ReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const demo = isLocalDemo();
  let loadFailed = false;
  let initialReport = null;
  let delivery = null;
  try {
    const store = getReportStore(demo ? await headers() : undefined);
    initialReport = await store.getReport(id);
    delivery = await store.getEmailDelivery(id).catch(() => null);
  } catch { loadFailed = true; }
  const content = getActiveTemplateContent();
  // Keep incompatible records out of the client component's serialized props.
  if (initialReport && !supportsReport(initialReport, content)) {
    const scores = historicalReadinessScores(initialReport, content);
    if (!scores) return <ReportUnavailable />;
    return (
      <main className="page-bg min-h-screen flex items-center justify-center px-4 py-8">
        <section className="card max-w-lg w-full">
          <h1 className="section-heading mb-3">Saved scores from an earlier assessment</h1>
          <p className="body-text mb-6">
            These are your original scores. We can’t confirm which questions you saw, so the
            answers, recommendations, PDF and email are unavailable.
          </p>
          <h2 className="font-semibold">Overall score</h2>
          <div className="flex items-baseline justify-between mb-6">
            <strong className="text-3xl">{scores.percentage}%</strong>
            <span>{scores.total} / {scores.max}</span>
          </div>
          <dl>
            {scores.pillars.map(([id, score]) => (
              <div key={id} className="flex justify-between border-t py-2">
                <dt className="capitalize">{id}</dt>
                <dd>{score} / 5</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
    );
  }

  return <ReportView demo={demo} token={id} initialReport={initialReport} content={content} delivery={delivery} loadFailed={loadFailed} />;
}
