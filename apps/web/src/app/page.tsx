import { isLocalDemo } from "@/lib/local-demo";
import Link from "next/link";
import { getActiveTemplateContent } from "@/lib/active-template";
import { SiteHeader } from "@/components/SiteHeader";

/**
 * Accent colour → CSS variable mapping for value-prop cards.
 *
 * Each entry maps the string name used in content.ts valueProps[n].accent
 * to the CSS custom property that supplies the colour at runtime.
 *
 * To add a new accent colour (e.g. "indigo"):
 *   1. Add the CSS var default to accelerator.css :root
 *        --color-indigo: #4f46e5;
 *   2. Add it here:
 *        indigo: "var(--color-indigo)",
 *   3. Use it in content.ts:
 *        { title: "...", body: "...", accent: "indigo" }
 *
 * That's it — no other files need changing for a new card accent.
 * (If you also want it overridable per-template, add it to brand.colors
 * in content.ts AND add the injection line in layout.tsx.)
 */
const ACCENT_VAR: Record<string, string> = {
  teal: "var(--color-accent-teal)",
  primary: "var(--color-primary)",
  pink: "var(--color-accent-pink)",
  green: "var(--color-accent-green)",
  purple: "var(--color-purple)",
};

function accentColor(accent?: string): string {
  return accent ? (ACCENT_VAR[accent] ?? "var(--color-primary)") : "var(--color-primary)";
}

export default function Home() {
  const content = getActiveTemplateContent();
  const { landing, brand } = content;
  const logoPath = brand?.logoPath ?? brand?.logo?.light ?? "/logos/accelerator.svg";
  const brandName = brand?.name ?? "ScoreKit";
  const valueProps = landing.valueProps ?? [];
  const timeEstimate = landing.timeEstimate;
  const demo = isLocalDemo();
  const trustLine = demo ? "Download the PDF here. Email and tracking are off." : landing.trustLine;

  return (
    <main className="min-h-screen">
      <SiteHeader logoPath={logoPath} brandName={brandName} />

      {/* Hero Section */}
      <section className="hero-dark min-h-[80vh] flex flex-col">
        <div className="flex-1 flex items-center justify-center px-6 py-12">
          <div className="max-w-4xl mx-auto text-center">
            {demo && <p className="mb-4 font-semibold">Local demo · Use sample answers only. Reports expire after 15 minutes or a server restart.</p>}
            <h1 className="text-display text-5xl sm:text-7xl mb-6">
              {landing.headline === "Is your organisation ready for AI?" ? (
                <>
                  Is your organisation{" "}
                  <span className="text-highlight">ready for AI?</span>
                </>
              ) : (
                landing.headline
              )}
            </h1>
            <p
              className="text-lg md:text-xl mb-10 max-w-2xl mx-auto"
              style={{ color: "var(--color-text-on-dark-muted)" }}
            >
              {landing.subheadline}
            </p>
            <Link href="/quiz" className="btn-primary">
              {landing.ctaText}
              <svg className="ml-2 w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
              </svg>
            </Link>
            {timeEstimate && (
              <p className="mt-6 text-sm" style={{ color: "var(--color-text-on-dark-muted)" }}>
                {timeEstimate} • Personalised insights • Actionable recommendations
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Value Props Section */}
      {valueProps.length > 0 && (
        <section className="py-20 px-6" style={{ backgroundColor: "var(--color-bg-light)" }}>
          <div className="max-w-5xl mx-auto">
            <h2
              className="text-display text-3xl md:text-4xl text-center mb-4"
              style={{ color: "var(--color-text-on-light)" }}
            >
              What you&apos;ll discover
            </h2>
            <p
              className="text-center mb-12 max-w-2xl mx-auto"
              style={{ color: "var(--color-text-on-light-secondary)" }}
            >
              {landing.valuePropsIntro ?? "See what your answers reveal in each area."}
            </p>

            <div className="grid md:grid-cols-3 gap-6">
              {valueProps.map((prop) => {
                const color = accentColor(prop.accent);
                return (
                  <div key={prop.title} className="card-accent" style={{ borderLeftColor: color }}>
                    <div
                      className="w-12 h-12 rounded-lg flex items-center justify-center mb-4"
                      style={{ backgroundColor: color }}
                    >
                      <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                          d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                      </svg>
                    </div>
                    <h3 className="font-semibold text-lg mb-2" style={{ color: "var(--color-text-on-light)" }}>
                      {prop.title}
                    </h3>
                    <p className="text-sm" style={{ color: "var(--color-text-on-light-secondary)" }}>
                      {prop.body}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Bottom CTA Section */}
      <section className="py-16 px-6 text-center" style={{ backgroundColor: "var(--color-bg-muted)" }}>
        <div className="max-w-2xl mx-auto">
          <h2
            className="text-display text-2xl md:text-3xl mb-4"
            style={{ color: "var(--color-text-on-light)" }}
          >
            {landing.closingHeadline ?? `Ready to start ${content.meta.templateName}?`}
          </h2>
          {trustLine && (
            <p className="mb-8" style={{ color: "var(--color-text-on-light-secondary)" }}>
              {trustLine}
            </p>
          )}
          <Link href="/quiz" className="btn-secondary">
            {landing.ctaText}
          </Link>
        </div>
      </section>
    </main>
  );
}
