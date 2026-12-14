// Run after the default root production build. test-browser.mjs covers the
// questionnaire. Here we start at the gate with the same versioned tab state.
import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const web = new URL("../apps/web/", import.meta.url);
const chrome = [process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(p => p && existsSync(p));
if (!chrome) throw new Error("Set CHROME_PATH to your Chrome or Chromium executable.");
if (!existsSync(new URL(".next/BUILD_ID", web))) throw new Error("Run pnpm build first.");
if (readdirSync(web).some(name => /^\.env(?:$|\.local$|\.production(?:\.local)?$)/.test(name))) {
  throw new Error("Run delivery checks in a clean checkout without .env files.");
}

const { answers, templateId, templateVersion, result } = JSON.parse(
  readFileSync(new URL("test-fixtures/report.json", web), "utf8"),
);
const host = "127.0.0.1";
const reservation = createServer().listen(0, host);
await once(reservation, "listening");
const { port } = reservation.address();
await new Promise(resolve => reservation.close(resolve));
const origin = `http://${host}:${port}`;
const emailUrl = origin + "/api/report/email";
const server = fork(new URL("node_modules/next/dist/bin/next", web),
  ["start", "--hostname", host, "--port", String(port)], {
    cwd: web,
    execArgv: ["--require", fileURLToPath(new URL("./test-delivery-mock.cjs", import.meta.url))],
    env: {
      PATH: process.env.PATH, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1",
      UPSTASH_REDIS_REST_URL: "https://store.invalid", UPSTASH_REDIS_REST_TOKEN: "synthetic",
      EMAIL_FROM: "demo@example.invalid", BREVO_API_KEY: "synthetic", NEXT_PUBLIC_APP_URL: origin,
    },
  });
const exited = once(server, "exit");
const events = [];
server.on("message", message => events.push(message));

async function scenario(browser, code) {
  const page = await browser.newPage({ serviceWorkers: "block" });
  page.setDefaultTimeout(10000);
  const blocked = [];
  let creates = 0;
  let posts = 0;
  await page.route("**/*", route => {
    const url = route.request().url();
    if (new URL(url).origin !== origin) {
      blocked.push("external request");
      return route.abort();
    }
    if (url === emailUrl) posts++;
    if (url === origin + "/api/report/create") creates++;
    return route.continue();
  });

  async function openGate(version) {
    await page.evaluate(({ answers, completed }) => {
      sessionStorage.setItem("scorekit_answers", JSON.stringify(answers));
      sessionStorage.setItem("scorekit_result", JSON.stringify(completed));
    }, { answers, completed: { templateId, templateVersion: version, result } });
    await page.goto(origin + "/email");
  }

  await page.goto(origin);
  if (code === 201) {
    await openGate("retired");
    await page.getByRole("alert").filter({ hasText: /assessment has changed/ }).waitFor();
    assert.equal(creates + posts, 0);
    console.log("PASS stale quiz edition requires restart");
  }
  await openGate(templateVersion);
  for (const [id, text] of Object.entries({
    name: "Test Participant", email: "qa@example.invalid", company: "Example",
    role: "Tester", website: "example.invalid",
  })) await page.locator("#" + id).fill(text);
  await page.getByRole("checkbox").check();

  const pdf = page.getByRole("button", { name: "Download PDF report" });
  const retry = page.getByRole("button", { name: "Retry report email" });
  const status = page.getByRole("status");
  const replay = async () => {
    const token = new URL(page.url()).pathname.split("/").pop();
    const response = await page.request.post(emailUrl, { data: { token }, maxRedirects: 0 });
    return (await response.json()).status;
  };

  // The provider cannot settle until we explicitly release it. A duplicate
  // request during that wait must read the claim without a second send.
  const attempts = code === 422 ? [422, 201] : [code];
  for (const [index, responseCode] of attempts.entries()) {
    const button = index ? retry : page.getByRole("button", { name: "Get My Free Report" });
    const [[started]] = await Promise.all([
      once(server, "message", { signal: AbortSignal.timeout(10000) }),
      button.click(),
    ]);
    assert.equal(started, "provider");
    await page.waitForURL(origin + "/report/*");
    await pdf.waitFor();
    await status.filter({ hasText: /unconfirmed/ }).waitFor();
    assert.equal(await retry.count(), 0);
    assert.equal(await replay(), "sending");
    if (!index) {
      const [download] = await Promise.all([page.waitForEvent("download"), pdf.click()]);
      assert.equal(readFileSync(await download.path()).subarray(0, 5).toString(), "%PDF-");
    }
    const response = page.waitForResponse(emailUrl);
    server.send(responseCode);
    const expected = responseCode === 201 ? "accepted" : responseCode === 422 ? "failed" : "unknown";
    assert.equal((await (await response).json()).status, expected);
    if (expected === "failed") await retry.waitFor();
  }

  const accepted = code !== 503;
  const final = accepted ? /provider has accepted/ : /unconfirmed/;
  await status.filter({ hasText: final }).waitFor();
  await page.reload();
  await status.filter({ hasText: final }).waitFor();
  assert.equal(await retry.count(), 0);
  assert.equal(await replay(), accepted ? "accepted" : "unknown");
  assert.equal(creates, 1);
  assert.equal(posts, attempts.length);
  assert.deepEqual(events.splice(0), attempts.map(() => "provider"));
  assert.deepEqual(blocked, []);
  await page.close();
  console.log("PASS delivery", attempts.join(" then "), "report and PDF while pending, replay and reload");
}

let browser;
try {
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw new Error("Production server failed to start");
    const response = await fetch(origin, { redirect: "error" }).catch(() => null);
    if (response?.ok) break;
    if (i === 99) throw new Error("Timed out starting production server");
    await delay(100);
  }
  browser = await chromium.launch({ executablePath: chrome, args: [
    "--disable-background-networking", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
  ] });
  for (const code of [201, 503, 422]) await scenario(browser, code);
} finally {
  if (server.exitCode === null) server.kill("SIGTERM");
  await browser?.close();
  await exited;
}
