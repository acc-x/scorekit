# Web app route contract

All paths are relative to the deployment. For a base of `/assess`, create lives at `/assess/api/report/create`. Use [the URL helpers](../../apps/web/src/lib/urls.ts) for fetch calls, assets and absolute public links. Next navigation applies its own base path.

| Request | Input and result | Recovery |
|---|---|---|
| POST /api/report/create | JSON with templateId, templateVersion, answers, result and lead. The hosted gate sends name, email, company, role, website and a stable UUID submissionId. The server verifies options, recomputes the result, records the active version and reads back the saved report before returning token and report. The local demo substitutes a fictional identity. | Correct an invalid submission (400). An edition mismatch (409) requires a fresh assessment. Older clients may omit the version. For a storage failure (503) preserve the tab and retry the same payload with the same reference. A missing route (404) calls for a base-path check. |
| GET /report/{token} | Server reads the record and delivery state. The page distinguishes an expired report, a temporary outage and an unavailable version. | Keep the link private. Verify the deployed version before attempting another render. Never attach today's interpretation to an incompatible historical response. |
| POST /api/report/pdf | JSON with token and the corresponding report. Returns PDF bytes for compatible content. This endpoint renders the supplied record. Only a comparison with the stored original establishes provenance. | An unmatched edition (409) requires its original content. Use the fixture matching the selected configuration. |
| POST /api/report/email | JSON with token. The server uses the stored recipient and a stored send claim, then requests Brevo delivery with the PDF attached. Disabled in the local demo. | An accepted response means provider acceptance. If sending or uncertain, reconcile first. Only a definite failure is eligible for another send. An incompatible report is withheld. |

A saved report can open while delivery is pending. A browser reload checks delivery separately. Unversioned readiness reports whose original wording cannot be matched may display saved numbers only. See [compatibility](../../apps/web/src/lib/report-version.ts). A repository timestamp used in that inference cannot certify a particular site’s deployment time.

Browser session state, webhook payloads and hosting environment keys are separate contracts. API completion cannot prove inbox arrival or downstream receipt. The earlier draft endpoints for assessment start, answers, unlock, GHL sync and generic PDF generation are not supported routes. See [the code](../../apps/web/src/app/api/report/) and [scoring rules](SCORING-MODEL.md).
