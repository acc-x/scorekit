# Your first ScoreKit change

Start with the [local demo](README.md#run-a-demo). Choose the working instrument in both selectors. Use a clean fork and a short-lived branch. Search the [issue list](https://github.com/acc-x/scorekit/issues) and [active PRs](https://github.com/acc-x/scorekit/pulls) before taking on work. State the intended result, current behaviour and affected instrument.

## Try one bounded exercise

1. Run the two [example checks](apps/web/src/lib/questions/report-fixtures.test.ts) using `pnpm --filter web exec vitest run src/lib/questions/report-fixtures.test.ts`.
2. Locally, in the synthetic readiness example, change the result band from Emerging to Progressing. Rerun the checks. One should fail. Restore that field to Emerging before continuing.
3. Pick a missing test for an existing example. A useful first contribution is a new edge case with a clear expected report detail. Run the test against the unchanged implementation and show why the result matters. Use fictional names and example.com if a field needs an address.
4. For a new assessment, follow the [authoring guide](docs/06-template-authoring/README.md). Include an instrument version, worked outcome and example report. Never commit customer records, private report links, credentials or generated test PDFs.

## Before opening a pull request

Use Node 22 and pnpm 10.18.3. Run these commands from the root in a clean worktree. Stop any Next development server in that worktree before starting the browser run.

```sh
pnpm install --frozen-lockfile
pnpm --filter web lint --max-warnings=0
pnpm typecheck
pnpm test
pnpm build
pnpm test:browser
```

The browser check requires Chrome or Chromium. Set `CHROME_PATH` to its executable if discovery fails. Installing Poppler's `pdftotext` enables first-page text checks too. The browser script starts isolated servers, so a running instance or provider keys are unnecessary.

Keep the diff focused. Link the issue, provide before/after evidence, and describe the rollback. Identify who can review changes to the instrument, compatibility, privacy, branding or delivery. Maintainers check regressions and examples before merging. Approval to edit code does not grant the right to send test mail, change client data or deploy a fork on someone else's accounts.

For sensitive issues, avoid a public example. Use the repository's private reporting option if enabled, or ask the maintainer for a private channel without including the details. No guaranteed response time is implied.
