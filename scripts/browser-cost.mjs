// Report the size of the initial JS referenced by production HTML. This is
// a repeatable build measure, not a substitute for mobile or field timings.
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const build = new URL("../apps/web/.next/", import.meta.url);
const budgets = {index: 200000, quiz: 270000, email: 250000};
for (const [page, budget] of Object.entries(budgets)) {
  const html = readFileSync(new URL("server/app/" + page + ".html", build), "utf8");
  const files = new Set([...html.matchAll(/\/_next\/(static\/chunks\/[^"?]+\.js)/g)].map(m => m[1]));
  if (!files.size) throw new Error("Expected script chunks in the " + page + " build");
  const sizes = [...files].map(path => readFileSync(new URL(path, build)));
  const bytes = sizes.reduce((sum, body) => sum + body.length, 0);
  const gzip = sizes.reduce((sum, body) => sum + gzipSync(body, {level: 9}).length, 0);
  console.log(JSON.stringify({page, chunks: files.size, bytes, gzip, budget, review: gzip > budget}));
}
