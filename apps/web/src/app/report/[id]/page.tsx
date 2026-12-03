import { getReportStore } from "@/lib/report-store";
import { getActiveTemplateContent } from "@/lib/active-template";
import { ReportView } from "./ReportView";

export default async function ReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  // Server-side fetch (works when Upstash is configured).
  // Falls back to null in local dev (localStorage not available server-side).
  let loadFailed = false;
  let initialReport = null;
  let delivery = null;
  try {
    const store = getReportStore();
    initialReport = await store.getReport(id);
    delivery = await store.getEmailDelivery(id).catch(() => null);
  } catch { loadFailed = true; }
  const content = getActiveTemplateContent();

  return <ReportView token={id} initialReport={initialReport} content={content} delivery={delivery} loadFailed={loadFailed} />;
}
