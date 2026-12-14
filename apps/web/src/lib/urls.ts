// Next Link and router.push already apply basePath. Browser fetch, Image sources
// and metadata don't. Keep paths passed to Next navigation unprefixed.
export function basePath(): string {
  const path = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").trim().replace(/\/+$/, "");
  if (path && (!path.startsWith("/") || path.startsWith("//") || /[\\?#]/.test(path))) {
    throw new Error("NEXT_PUBLIC_BASE_PATH must be a local path starting with a single /");
  }
  return path;
}

export function reportApiPath(endpoint: "create" | "email" | "pdf"): string {
  return `${basePath()}/api/report/${endpoint}`;
}

/** Template URLs may be absolute, or paths to files in public/. */
export function assetUrl(url: string): string {
  if (!url.startsWith("/") || url.startsWith("//")) return url;
  const prefix = basePath();
  return url.startsWith(`${prefix}/`) ? url : `${prefix}${url}`;
}

export function reportPath(token: string): string {
  return `/report/${encodeURIComponent(token)}`;
}

/** The configured public URL already includes the deployment path. */
export function publicReportUrl(token: string, fallbackOrigin?: string): string {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || fallbackOrigin;
  if (!appUrl) throw new Error("Public report URL is not configured");
  const url = new URL(appUrl);
  if (!["https:", "http:"].includes(url.protocol) || url.search || url.hash || url.username || url.password) {
    throw new Error("NEXT_PUBLIC_APP_URL must be an HTTP(S) URL with no credentials, query or fragment");
  }
  const path = url.pathname.replace(/\/+$/, "") || basePath();
  return `${url.origin}${path}${reportPath(token)}`;
}
