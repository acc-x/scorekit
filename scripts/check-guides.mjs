// Check the current entry points. Historic session logs describe older code.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8");
const projects = { root: "package.json", web: "apps/web/package.json" };
const commands = Object.fromEntries(Object.entries(projects).map(([key, path]) =>
  [key, JSON.parse(read(path)).scripts]));

for (const file of [
  "README.md", "CLAUDE.md", "CONTRIBUTING.md", "docs/06-template-authoring/README.md",
  "docs/03-engineering/ARCHITECTURE.md", "docs/03-engineering/API-SPEC.md",
  "docs/03-engineering/SCORING-MODEL.md", "docs/04-ops/DEPLOYMENT.md",
  "docs/04-ops/ENV-VARS.md", "docs/04-ops/HANDOVER.md", "docs/05-open-source/DEMONSTRATION.md",
]) {
  const text = read(file);
  for (const [, link] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    const target = new URL(link, new URL(file, root));
    if (target.protocol === "file:") {
      assert(target.href.startsWith(root.href) && existsSync(target), file + " → " + link);
    }
  }
  for (const [, scope, name] of text.matchAll(/^(?:\s*|.*`|.*=\S+ )pnpm (?:--filter (web) )?([\w:-]+)/gm)) {
    if (["exec", "install"].includes(name) || /^\d/.test(name)) continue;
    assert(Object.hasOwn(commands[scope ?? "root"], name), file + " → pnpm " + name);
  }
}
console.log("PASS contributor links and package scripts");
