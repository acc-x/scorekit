# Configuration by environment

Start with the [demo](../../README.md#run-a-demo) on loopback using a fresh checkout. Do not copy an environment file or supply real provider variables for that path. For hosting, use [the deployment guide](DEPLOYMENT.md) and the [blank example](../../apps/web/.env.example).

| Variable | When required | Meaning |
|---|---|---|
| SCOREKIT_DEMO | Local demonstration only | Set to 1 with Next development and a loopback host. Remove storage variables first. No fallback for hosted deployments. |
| NEXT_PUBLIC_APP_URL | Hosted reports | The public HTTP(S) URL, including any base path, without credentials, query or fragment. |
| NEXT_PUBLIC_BASE_PATH | Nested deployments | The path beginning with a single slash, such as /assess. Omit at the root. |
| SCOREKIT_TEMPLATE_ID and NEXT_PUBLIC_SCOREKIT_TEMPLATE_ID | Both for a non-default instrument | Set the same ID on the server and in the browser build. Default ai-readiness. Alternative ai-capability. |
| UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN | Hosted storage | REST endpoint and token, or use the KV aliases below. |
| KV_REST_API_URL and KV_REST_API_TOKEN | Alternative hosted storage | Managed pair. Omit manual variables when using these aliases, including empty strings. |
| EMAIL_PROVIDER | Optional | Defaults to brevo, the only current selection. |
| BREVO_API_KEY and EMAIL_FROM | Hosted delivery | Transactional key and verified sender. EMAIL_FROM_NAME is an optional display name. |
| NEXT_PUBLIC_WEBHOOK_URL | Optional | Browser-visible destination for the lead, result, answers, consent details and report link. No embedded secrets. Delivery is best effort. |
| NEXT_PUBLIC_POSTHOG_PROJECT_KEY and NEXT_PUBLIC_POSTHOG_HOST | Optional | The key enables quiz analytics. The host defaults to the EU ingestion endpoint. |

Values starting with NEXT_PUBLIC_ are visible to the browser. Rebuild after changing them. Store private credentials only with the host or in an ignored local file on a dedicated integration checkout. Treat report links and raw responses as private. Confirm the correct environment and connection health before any hosted acceptance. For previous deployments see the [operating guide](READINESS-RECOVERY.md).
