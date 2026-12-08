const ATTRIBUTION_STORAGE_KEY = "scorekit_attribution";
const UTM_PARAMETERS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const;

type UtmParameter = (typeof UTM_PARAMETERS)[number];
type AttributionKey = UtmParameter | "referrer_url" | "referring_domain" | "referrer_source";
export type AttributionProperties = Partial<Record<AttributionKey, string>>;

function readStoredAttribution(): AttributionProperties {
  try {
    const stored = sessionStorage.getItem(ATTRIBUTION_STORAGE_KEY);
    if (!stored) return {};
    const parsed = JSON.parse(stored) as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(parsed).filter(([, value]) => typeof value === "string" && value.length > 0)
    ) as AttributionProperties;
  } catch {
    return {};
  }
}

function writeStoredAttribution(attribution: AttributionProperties) {
  try {
    sessionStorage.setItem(ATTRIBUTION_STORAGE_KEY, JSON.stringify(attribution));
  } catch {
    // Analytics attribution must never block the quiz.
  }
}

function currentReferrerAttribution(): AttributionProperties {
  if (!document.referrer) return { referrer_source: "direct" };

  try {
    const referrerUrl = new URL(document.referrer);
    return {
      referrer_url: document.referrer,
      referring_domain: referrerUrl.hostname,
      referrer_source: referrerUrl.hostname,
    };
  } catch {
    return { referrer_url: document.referrer };
  }
}

/**
 * Capture first-touch campaign attribution for this browser tab.
 *
 * The quiz is a short multi-page flow and PostHog persistence is memory-only,
 * so UTM parameters on the landing URL would otherwise be lost before the
 * completion event. sessionStorage is already the flow's state handoff mechanism;
 * this stores only attribution metadata, never respondent answers or lead PII.
 */
export function captureAttribution(): AttributionProperties {
  if (typeof window === "undefined") return {};

  const attribution = readStoredAttribution();
  const params = new URLSearchParams(window.location.search);

  for (const parameter of UTM_PARAMETERS) {
    const value = params.get(parameter);
    if (value && !attribution[parameter]) attribution[parameter] = value;
  }

  // Keep the first attribution state for the tab, including an explicit
  // direct visit. A later same-app reload can otherwise masquerade as the
  // original source when document.referrer points back at the quiz itself.
  if (!attribution.referrer_source) {
    Object.assign(attribution, currentReferrerAttribution());
  }

  writeStoredAttribution(attribution);
  return attribution;
}
