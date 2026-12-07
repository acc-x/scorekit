# Organisation AI Readiness: operation and recovery

Work: #33 (December recurrence); related historical email incident #35 and public-claim correction #36. This is a bounded defect repair of the existing product, not a new reusable-system build or a client handover project. Sales strategy, outreach and company folder changes are excluded.

## Product and acceptance

The free `ai-readiness` product is a leader's self-report about the organisation across five pillars. It has 30 questions: 24 scored maturity answers and six context questions. It is separate from individual AI Capability and any blended organisation report. Results are rules-based suggestions, not independently validated employee capability or a benchmark against other organisations. Existing four score bands are unchanged.

Scores sum the 24 answers (1–5), divide by 120 and round to a whole percentage. Pillar means round to one decimal. Web and PDF use the same low/medium/high advice thresholds (2.2/3.6). The server recomputes scores; missing or invalid diagnostic answers are rejected.

Completion requires an actual public questionnaire submission, persistent report after refresh, independently checked scores, inspected downloadable PDF, and actual receipt in the nominated test inbox with an opening PDF and working link. HTTP success from the email provider is only acceptance for processing, not receipt. Never close #33 based solely on unit tests or a deployment.

## Current ownership and runtime

Canonical repo: `acc-x/scorekit` (public). Vercel project: `scorekit-web`, ID `prj_Yy5amQBLMxMAqBZy2fWKAp7Jl5ZY`, team `acc-x-projects`. Root: `apps/web`. Public URL: `https://quiz.accelerator-x.ai`. Default template: `ai-readiness`; any explicit server/client template settings must match. Historical GitHub owner names in docs and Vercel link metadata can be stale; confirm repository ID and deployed commit before release.

The code uses Upstash REST and Brevo, with pdfkit producing the download and email attachment. Store credentials must be a matched URL/token pair; `UPSTASH_REDIS_REST_*` takes precedence over `KV_REST_API_*`. Production without persistent storage fails closed. Credentials never belong in issues, fixtures, evidence or source control.

## December incident and preservation

The 2 December 2026 23:33:32 UTC production log shows DNS ENOTFOUND at report creation for the configured Upstash endpoint. Vercel identifies `scorekit-web-redis` as archived due to inactivity. The August #33 replacement had itself been archived; swapping databases without addressing lifecycle repeats the problem. Brevo account authentication was HTTP 200 on 3 December (this does not prove email delivery).

The Upstash console offers the original database's `scorekit-web-redis-before-deletion backup-2026-10-10`. Recovery must restore that backup into a new, empty target before switching production credentials. Preserve the original archived resource and backup. Verify recovered report keys and count, and search only the explicitly authorised QA identity for a possible partial write. Never flush a populated target or overwrite existing report records. Recovery completed 3 December 2026 into `scorekit-readiness-recovery`; three original report records were recovered and fingerprinted before any new QA write. The authorised 2 December QA email has no match in this restored snapshot. That snapshot is dated 10 October; this check alone is not a search of a later live database. The incident DNS failure occurred before Redis could be reached. The old archived resources/backups were retained. Obsolete resource connections were disconnected and the recovered resource connected to the existing project; a new deployment is still needed to apply the credentials. Record final cutover evidence on #33.

Free-tier inactivity archival remains a reliability limitation unless the owner chooses a suitable paid plan or maintained monitoring/operating arrangement. Do not manufacture traffic or claim a one-time smoke test prevents future archival. Andy explicitly chose to keep the free tier on 3 December 2026; no paid plan or artificial keep-alive traffic was enabled. Provider documentation: https://upstash.com/docs/redis/help/faq and https://upstash.com/docs/redis/features/backup .

## Failure and retry contract

The browser saves a submission UUID with its exact payload before creating a report. Identical retries in the same tab use that UUID. Redis SET NX ensures the report is created once; a conflicting payload is rejected. Successful creation requires read-back. A lost response can be retried in the same tab without creating another report. Editing answers/details creates a different submission; closing the tab can lose this recovery reference.

Email requests accept only a token and use the stored recipient/report. The persistent `scorekit:email:<token>` state is claimed atomically before rendering/sending. States are `sending`, `accepted`, `failed`, `unknown` (each timestamped). Only an absent state or definite `failed` state can claim another attempt. A provider timeout, server interruption, or failure to persist acceptance must not trigger an automatic resend. The report and PDF remain usable independently. Legacy reports with no status do not claim they were emailed.

For an `unknown` or stuck `sending` email, inspect the Brevo event log for the stored recipient and time, then the actual inbox if authorised. Do not clear the claim and blindly retry. A definite rejection or pre-send PDF error permits the user to retry email from the report page. Provider acceptance text explicitly does not assert inbox receipt.

Storage failures on an existing report are described as temporary unavailability, not an invalid link. Preserve the URL and refresh later.

## Lead capture and follow-up boundary

The old deployed `NEXT_PUBLIC_WEBHOOK_URL` targets `n8n.heyandycarroll.com`, recorded retired in `acc-x/ax-agent-hub#3024` / PR #3025. It is downstream of report creation and did not cause the DNS error above. This release blocks that hostname, including stale browser configuration after rebuilding. It does not reactivate n8n or substitute a destination.

Reports and lead details are stored in Upstash. Brevo receives the stored recipient, score summary, report link and PDF when email is submitted. PostHog project 135921 receives only the quiz funnel events and attribution properties described in `docs/03-engineering/ANALYTICS.md`; answers and lead fields must not be sent there. No verified Airtable record, GHL sync, named Sales owner notification or nurture workflow follows from these operations. Other configured webhook hosts retain the platform's legacy best-effort behaviour, which is not a delivery guarantee. Any new integration requires an agreed destination, provenance/deduplication contract and controlled receiving-system evidence.

## Release and rollback

Use an issue worktree and reviewed PR; never push main directly. Run Node 22, `pnpm typecheck && pnpm test && pnpm build`, and local failure-path UAT. Confirm green CI on the reviewed head. Recheck the production alias and commit after deployment, then perform the controlled live recipient test. Do not book the optional report CTA or contact prospects.

Environment updates require a new Vercel deployment to take effect. Preserve an access-controlled copy of previous configuration for incident investigation, without committing secrets. Rolling back code must not restore a dead database endpoint. Existing `scorekit:report:<UUID>` keys and JSON records remain compatible; added email status keys do not change report contents. Restored data and the archived source must be retained during rollback.

Richard/Oakleaf and the five-prospect batch remain held. Sales reviews the verified recipient evidence before deciding on outreach.
