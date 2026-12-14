// Run from the repository root with pnpm test:browser. Only talks to a local
// throwaway development server. Exercise the real controls and delivery JSON.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { once } from "node:events";
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";

const host = "127.0.0.1";
const web = new URL("../apps/web/", import.meta.url);
const chrome = [process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(p => p && existsSync(p));
if (!chrome) throw new Error("Set CHROME_PATH to your Chrome or Chromium executable.");
if (readdirSync(web).some(name => /^\.env(?:$|\.local$|\.development(?:\.local)?$)/.test(name))) {
  throw new Error("Run browser checks in a clean checkout without .env files.");
}

async function preview(template, prefix, exercise) {
  const reservation = createServer().listen(0, host);
  await once(reservation, "listening");
  const { port } = reservation.address();
  await new Promise(resolve => reservation.close(resolve));
  const origin = "http://" + host + ":" + port;
  const server = spawn(process.execPath, [
    "node_modules/next/dist/bin/next", "dev", "--hostname", host, "--port", String(port)
  ], {
    cwd: web, stdio: ["ignore", "inherit", "inherit"],
    env: {
      PATH: process.env.PATH, HOME: process.env.HOME, CI: "true",
      SCOREKIT_DEMO: "1", NEXT_TELEMETRY_DISABLED: "1",
      SCOREKIT_TEMPLATE_ID: template, NEXT_PUBLIC_SCOREKIT_TEMPLATE_ID: template,
      NEXT_PUBLIC_BASE_PATH: prefix,
    },
  });
  const exited = once(server, "exit");
  try {
    for (let i = 0; i < 150; i++) {
      if (server.exitCode !== null) throw new Error("Preview failed to start");
      const res = await fetch(origin + prefix + "/quiz").catch(() => null);
      if (res) {
        await res.body?.cancel();
        assert.equal(res.status, 200);
        return await exercise(origin);
      }
      await delay(200);
    }
    throw new Error("Timed out starting preview");
  } finally {
    if (server.exitCode === null) server.kill("SIGTERM");
    await exited;
  }
}

async function answerAll(page, expected) {
  const body = page.locator(".flow-panel-body");
  const heading = body.locator("h1, h2").first();
  let count = 0;
  while (count < expected) {
    const before = await heading.innerText();
    await page.waitForFunction(() =>
      document.activeElement?.matches(".flow-panel-body h1, .flow-panel-body h2")
    );
    const next = page.getByRole("button", { name: /^Next/ });
    const intro = page.getByRole("button", { name: /^Continue/ });
    if (await intro.isVisible()) {
      await intro.press("Enter");
    } else {
      count++;
      if (await body.locator("select").count()) {
        await body.locator("select").selectOption({ index: 1 });
      } else if (await body.locator("textarea").count()) {
        await body.locator("textarea").fill("I summarised a fictional project plan and checked the dates.");
      } else if (await body.locator("input[type=checkbox]").count()) {
        await body.locator("input[type=checkbox]").first().check();
      } else {
        await body.getByRole("radio").first().press("Space");
        assert.equal(await body.getByRole("radio", { checked: true }).count(), 1);
      }
      await next.press("Enter");
    }
    if (count < expected) {
      await page.waitForFunction(previous => {
        const current = document.querySelector(".flow-panel-body h1, .flow-panel-body h2");
        return current && current.innerText !== previous;
      }, before);
    }
  }
}

async function scenario(browser, { template, prefix, total, band, title, width }) {
  await preview(template, prefix, async origin => {
    const context = await browser.newContext({ serviceWorkers: "block", viewport: { width, height: 844 } });
    const page = await context.newPage();
    const unwanted = [];
    const base = origin + prefix;
    await context.route("**/*", route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== origin || url.pathname.includes("/api/report/email")) {
        unwanted.push(url.origin === origin ? "email" : "non-local request");
        return route.abort();
      }
      return route.continue();
    });
    try {
      await page.goto(base + "/quiz");
      // Check the actual faces used by the browser. A successful download
      // alone does not prove that a :root font token resolves correctly.
      const heading = page.locator(".flow-panel-body h1, .flow-panel-body h2").first();
      await heading.waitFor();
      const fonts = await heading.evaluate(async node => {
        await document.fonts.ready;
        const family = element => getComputedStyle(element).fontFamily.split(",")[0].replace(/["']/g, "");
        const loaded = [...document.fonts].filter(face => face.status === "loaded")
          .map(face => face.family.replace(/["']/g, ""));
        return { heading: family(node), body: family(document.body), loaded };
      });
      assert.match(fonts.heading, /dm\s*sans/i);
      assert.match(fonts.body, /inter/i);
      assert.ok(fonts.loaded.includes(fonts.heading) && fonts.loaded.includes(fonts.body));
      await answerAll(page, total);
      await page.waitForURL(base + "/email");
      const [response] = await Promise.all([
        page.waitForResponse(r => r.url() === base + "/api/report/create"),
        page.getByRole("button", { name: "View demo report" }).click(),
      ]);
      assert.equal(response.status(), 200);
      const { report } = await response.json();
      assert.equal(report.templateId, template);
      assert.equal(report.result.percentage, 20);
      assert.equal(report.result.band, band);
      await page.waitForURL(base + "/report/*");
      for (const text of [title, "20%", band]) {
        await page.getByText(text, { exact: true }).first().waitFor();
      }
      await page.reload();
      const [pdf, download] = await Promise.all([
        page.waitForResponse(r => r.url() === base + "/api/report/pdf"),
        page.waitForEvent("download"),
        page.getByRole("button", { name: "Download PDF report" }).click(),
      ]);
      assert.equal(pdf.status(), 200);
      assert.equal(await download.failure(), null);
      const bytes = readFileSync(await download.path());
      assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
      const parsed = spawnSync("pdftotext", ["-f", "1", "-l", "1", "-", "-"], { input: bytes });
      if (parsed.error?.code === "ENOENT") {
        console.log("pdftotext unavailable, skipped first-page text checks.");
      } else {
        assert.equal(parsed.status, 0);
        const text = parsed.stdout.toString();
        for (const label of [title, "20%", band]) assert(text.includes(label), label);
      }
      assert.deepEqual(unwanted, []);
      console.log("PASS", template, total, "questions, report, refresh and PDF on", prefix || "/");
    } finally {
      await context.close();
    }
  });
}

const browser = await chromium.launch({ executablePath: chrome });
try {
  await scenario(browser, {template: "ai-readiness", prefix: "", total: 30, width: 390,
    band: "Starting", title: "AI readiness report"});
  await scenario(browser, {template: "ai-capability", prefix: "/assess", total: 17, width: 1280,
    band: "Exploring", title: "AI capability report"});
} finally {
  await browser.close();
}
