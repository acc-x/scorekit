# ScoreKit independent local reproduction

An independent Codex agent reviewed the five handover documents, contributor guide, scoring, configuration, recovery and template authoring instructions on 14 December 2026. The local prototype passed. Human approval, hosted operations and public release remain separate.

- Commit `366ec4e01e96893212c36fbe99b4a0e27fe998ee` from a fresh Git archive, with a separate copy of the supplied manifest. All nine source hashes matched. The structural check returned fingerprint `234a5bc1ee9e9d3e405bdc9350047300f744ac62d7a641fd650a9ca17aec15ea` without failures.
- Node 22.24.0 and pnpm 10.18.3 installed all 506 packages from cache with `--offline --frozen-lockfile`. No provider configuration was supplied. Both Next development runs used explicit demo mode and 127.0.0.1 port 3490. The second run set both template selectors to ai-capability.
- In headless Chromium with Playwright, both landing and quiz pages returned HTTP 200 for both instruments. The README test-data control and View demo report gave a PDF with 60% Progressing for readiness and 60% Applying for capability. A second pass used the answer helper from the repository browser check on all 30 and 17 questions respectively. Minimum diagnostic answers produced 20% Starting and 20% Exploring on the web and the first page of the downloaded PDF. In all four journeys the report creation and PDF requests returned 200, the opening report text survived a reload and no external browser request was observed.
- The two headless sample commands ran with the matching server. Poppler extracted 54% Emerging from page one of the six-page readiness PDF and 57% Applying from page one of the five-page capability PDF. These fixtures are independent of the test-data control.
- Both fixture tests passed. Changing the readiness fixture band to Progressing caused only its test to fail at report-fixtures.test.ts line 37 with calculated band Emerging. Restoring the fixture returned both tests to green. The Clover Club web and PDF authoring example passed as well.

## Decisions and limits

Search issues and open pull requests before proposing a change. Describe the desired outcome, present behaviour and affected instrument. For an extension, register matching core content and web questions, give an edition and a worked example, then link the issue in a focused pull request with synthetic tests, compatibility, rollback and a named reviewer. Use private reporting for sensitive concerns or ask for a private channel without disclosing details.

Agree scoring and version changes with the instrument owner. Scores weight individual diagnostic items equally and exclude context. The minimum possible score of 20% makes Getting Started unreachable in capability 1.1.0. Neither example proves independent competence, a competitive ranking or financial returns.

Name an operator and support contact. Review rights, branding, consent, retention, sender, allowed destinations and deployment configuration before collecting responses. Local reports are temporary, limited to 100 for up to 15 minutes and lost on restart. Protect report links. Hosted operation needs a dedicated persistent store. A submission 404 warrants a prefix and proxy check. For storage failure retain the original reference and retry unchanged in the same tab after recovery. Preserve records and roll back incompatible editions to a compatible build and configuration. Reconcile uncertain sends before retrying. Local success cannot establish provider acceptance, inbox receipt or a CRM handoff.

No remote checkout, live service, email, external recipient or production deployment was tested. The PDF check covered extracted first-page text and page counts for fixed samples. Full manual visual review remains open.

## Incremental check • 14 December 2026

The same independent reviewer checked a second Git archive at `f561dae6e064e273772d32ac3a52a5088309b2b1` against the first. This check used the supplied updated manifest in place of the older manifest in that commit. All five handover documents were byte-identical. All nine source hashes matched the updated manifest. Only `apps/web/src/lib/report-model.ts` changed among those nine files. The revised package fingerprint was `4e034ff3310aab17f9e90854b3a61d6b76d912dddff2691ed050e0870fccb9e9`.

The extension issue template now asks for a fictional example and named reviewers. The guide checker passed. With the same offline frozen install, 29 tests passed across eight files covering the example fixtures, report model, PDF renderer, Garden check branding, demo mode, stale assessment versions and email gate recovery. Web and PDF now share the distinct highest score for the strength card and omit the card for ties or a low result.

Both loopback browser journeys passed again with all 30 and 17 questions, HTTP 200 landing, quiz, creation and PDF responses, unchanged opening text after reload and no external browser requests. The minimum profiles gave 20% Starting and 20% Exploring on screen and in the downloads. Both fixed PDFs retained the intended summary headline and showed 54% Emerging and 57% Applying respectively. This recheck covers local behaviour only.
