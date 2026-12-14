import { headers } from "next/headers";
import { LocalDemo } from "@/components/LocalDemo";
import { hasStorageCredentials, isLocalDemo, isLoopbackRequest } from "@/lib/local-demo";
import type { Metadata } from "next";
import { assetUrl } from "@/lib/urls";
import localFont from "next/font/local";
import "./globals.css";
import { getActiveTemplateContent } from "@/lib/active-template";
import { AttributionCapture } from "@/components/AttributionCapture";

// Both faces are local. Only attach the variables a template explicitly selects.
// Keep them on <html>, where the theme resolves its :root font properties.
const dmSans = localFont({
  src: "./fonts/dm-sans-latin-wght-normal.woff2",
  weight: "100 1000",
  variable: "--font-dm-sans",
  display: "swap",
  preload: false,
});

const inter = localFont({
  src: "./fonts/inter-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-inter",
  display: "swap",
  preload: false,
});

export async function generateMetadata(): Promise<Metadata> {
  const content = getActiveTemplateContent();
  const brand = content.brand;

  return {
    title: content.meta.pageTitle ?? content.meta.templateName,
    description: content.meta.description,
    ...(brand?.faviconPath && {
      icons: { icon: assetUrl(brand.faviconPath) },
    }),
    ...(brand?.ogImageUrl && {
      openGraph: {
        images: [{ url: assetUrl(brand.ogImageUrl) }],
        title: content.meta.pageTitle ?? content.meta.templateName,
        description: content.meta.description,
      },
      twitter: {
        card: "summary_large_image",
        images: [assetUrl(brand.ogImageUrl)],
      },
    }),
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const content = getActiveTemplateContent();
  const colors = content.brand?.colors;
  const demo = isLocalDemo();
  if (demo && (hasStorageCredentials() || !isLoopbackRequest(await headers()))) {
    return (
      <html lang="en">
        <body>
          <main>
            <h1>Local demo unavailable</h1>
            <p>Use the loopback address 127.0.0.1 and remove report storage credentials before starting the demo.</p>
          </main>
        </body>
      </html>
    );
  }

  /**
   * Runtime CSS custom property overrides.
   *
   * This <style> tag is injected into <head> by the server component on every
   * request. It overrides the default values in accelerator.css with the
   * active template's brand config — enabling multi-tenant theming without
   * switching CSS files.
   *
   * How to add a new brand token:
   * 1. Add it to TemplateContent['brand']['colors'] in content.ts
   * 2. Add a corresponding override line here
   * 3. Add the CSS var default to accelerator.css :root
   */
  const brandStyle = colors
    ? `:root {
  --color-primary: ${colors.primary};
  ${colors.primaryHover ? `--color-primary-hover: ${colors.primaryHover};` : ""}
  ${colors.highlight ? `--color-highlight: ${colors.highlight};` : ""}
  ${colors.accentTeal ? `--color-accent-teal: ${colors.accentTeal};` : ""}
  ${colors.accentPink ? `--color-accent-pink: ${colors.accentPink};` : ""}
  ${colors.bgDark ? `--color-bg-dark: ${colors.bgDark};` : ""}
}`
    : null;

  const typography = content.brand?.typography;
  const fontClasses = [
    typography?.displayFont === "DM Sans" && dmSans.variable,
    typography?.bodyFont === "Inter" && inter.variable,
  ].filter(Boolean).join(" ");

  return (
    <html lang="en" className={fontClasses || undefined}>
      <head>{brandStyle && <style dangerouslySetInnerHTML={{ __html: brandStyle }} />}</head>
      <body className="antialiased">
        {demo ? <LocalDemo>{children}</LocalDemo> : <><AttributionCapture />{children}</>}
      </body>
    </html>
  );
}
