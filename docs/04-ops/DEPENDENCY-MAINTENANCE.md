# Dependency maintenance

The **ScoreKit maintainer reviewing the pull request** owns dependency triage.
Name the reviewer in each upgrade PR and assign a second maintainer for a
runtime change, framework major or exception. Support covers Node 22.x while
[upstream maintains it](https://nodejs.org/en/about/previous-releases) and
pnpm 10.18.3. Plan the next Node line before end of support. Keep the root
engines, `.nvmrc`, both package manager pins and CI aligned.

## Review the inventory

After a frozen install, run these commands at the repository root.

```sh
node --test scripts/dependency-report.test.mjs
node scripts/dependency-report.mjs > /tmp/scorekit-dependencies.json
```

Run the report on the base and candidate checkouts with different output names.
Compare them with `diff -u` and attach the changes to the PR. The report lists
each resolved package and version once. A direct dependency of any workspace
takes precedence over a transitive occurrence of the same version. It includes
development and optional packages, excludes local workspace links and strips
machine paths. Use `pnpm -r why <package>` to trace a transitive change.

On pull requests changing manifests, lockfile, workspace configuration, Node
version or report script, CI runs this read-only check after installation.
A mismatch in the supported toolchain, Next and its lint config, or React and
React DOM produces a finding and a local exit code of 1. The CI step is advisory.
Frozen install, lint, typecheck, tests, build and browser checks remain required.
The inventory uses local pnpm data and makes no advisory or registry queries.
Review upstream release notes and any existing repository alerts separately.
Check with the repository owner for organisation-level automation before
adding dependency tooling. This workflow adds no schedules or automatic merges.

## Upgrade and rollback

1. Open a branch from a known passing commit. Record its SHA, inventory and
   current test results. Group low-risk development patches by tool. Keep
   framework, runtime, renderer and service SDK changes independently reversible.
   Update the intended manifests with pnpm and review the regenerated lockfile,
   including transitive changes and any new install scripts.
2. For Next, pin `next` and `eslint-config-next` together. For React, pin
   `react` and `react-dom` together and verify compiler, peer and type support.
   For pdfkit, review the [renderer guide](../05-open-source/PDF-RENDERER.md)
   and inspect logos, links, footers, page breaks and final calls to action.
   For Node or pnpm, test clean checkouts on both current and proposed tools.
   Update the inventory checks and these instructions with a support change.
3. In a clean candidate checkout run `pnpm install --frozen-lockfile`,
   `pnpm --filter web lint --max-warnings=0`, `pnpm typecheck`, `pnpm test`,
   `pnpm build` and `pnpm test:browser`. Verify both templates locally using
   the synthetic preview below. Record commands, versions, test results and
   page counts in the PR. Use no credentials or real submissions.
4. Hold for review on high or critical advisories, unexpected executable
   install scripts, unresolved peer conflicts, test failures or report changes.
   Triage actively exploited or critical issues immediately. Record the owner,
   affected versions, exposure, mitigation and expiry for any accepted risk.
   A second maintainer reviews the exception before merge and the owner
   revisits it by expiry. Keep the required checks enabled.
5. If validation regresses, revert the upgrade as a unit, including its lockfile,
   runtime pins and matching configuration. Repeat the frozen checks and both
   fixture previews against the recorded baseline. Attach the results to the
   rollback PR. Handle any release through the normal deployment process.

## Check both templates

Start the first server in one terminal and run its preview in a second.
Inspect `apps/web/test-output.pdf` before the next preview overwrites it.
Stop the first server before starting the second. Use an unused loopback port
in both terminals if needed.

```sh
# Readiness
PORT=3465 pnpm dev --hostname 127.0.0.1
PORT=3465 NO_OPEN=1 pnpm --filter web test:pdf

# Capability
PORT=3465 SCOREKIT_TEMPLATE_ID=ai-capability NEXT_PUBLIC_SCOREKIT_TEMPLATE_ID=ai-capability pnpm dev --hostname 127.0.0.1
PORT=3465 NO_OPEN=1 FIXTURE=test-fixtures/report-ai-capability.json pnpm --filter web test:pdf
```

These previews exercise the local PDF renderer only. They provide no evidence
of storage, email or CRM delivery.
