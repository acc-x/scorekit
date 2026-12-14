# ScoreKit architecture

One Next.js deployment selects one assessment. A deployment carries the content and questions registered in that build. The two selectors must agree. Separate deployments need their own configuration and data ownership.

| Stage | Source | Contract |
|---|---|---|
| Select | [Core content](../../packages/core/src/templates/index.ts) and [web questions](../../apps/web/src/lib/questions/) | Match IDs, sections, pillar vocabulary and scoring bands. |
| Collect | [Quiz](../../apps/web/src/app/quiz/page.tsx) and [gate](../../apps/web/src/app/email/EmailGatePage.tsx) | The tab passes answers and results through session storage. Hosted submission retries reuse a reference for the same payload. |
| Score and store | [Create](../../apps/web/src/app/api/report/create/route.ts) and [store](../../apps/web/src/lib/report-store/) | Validate, recompute, persist and read back. The hosted store is Upstash. An explicitly enabled local demonstration has its own temporary lifetime. |
| Present | [Report page](../../apps/web/src/app/report/%5Bid%5D/page.tsx) and [PDF](../../apps/web/src/app/api/report/pdf/route.ts) | Check instrument compatibility before rendering. Share the answer projection, score interpretation and narrative source. |
| Deliver | [Email route](../../apps/web/src/app/api/report/email/route.ts) | Claim a send against the stored record. Only a definite failure permits another send. |
| Optional integrations | [Analytics](../../apps/web/src/lib/analytics.ts) and the hosted gate | Quiz events and a best-effort webhook have distinct meanings. Neither establishes receipt by a business owner. |

Use the [route contract](API-SPEC.md), [score rules](SCORING-MODEL.md) and [configuration](../04-ops/ENV-VARS.md) as the implementation reference. Product proposals and the older CRM design notes are historical design material. There is no generic CRM sync service in the current web routes.
