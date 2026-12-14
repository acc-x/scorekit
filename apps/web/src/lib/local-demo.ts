// Server-only policy. No public env flags, query strings or cookies opt a visitor in.
export function isLocalDemo() {
  return process.env.NODE_ENV === "development" && process.env.SCOREKIT_DEMO === "1";
}

export function hasStorageCredentials() {
  return Boolean(process.env.UPSTASH_REDIS_REST_URL || process.env.UPSTASH_REDIS_REST_TOKEN
    || process.env.KV_REST_API_URL || process.env.KV_REST_API_TOKEN);
}

export function isLoopbackRequest(headers: Pick<Headers, "get">) {
  // In addition to binding dev to 127.0.0.1, refuse forwarded and cross-origin traffic.
  const host = headers.get("host");
  if (!host || !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host)) return false;
  const origin = headers.get("origin");
  if (origin && origin !== `http://${host}` && origin !== `https://${host}`) return false;
  const forwardedHost = headers.get("x-forwarded-host");
  const address = headers.get("x-forwarded-for");
  return !headers.get("forwarded") && (!forwardedHost || forwardedHost === host)
    && (!address || ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(address));
}
